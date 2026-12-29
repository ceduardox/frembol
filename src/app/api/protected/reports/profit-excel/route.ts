import ExcelJS from 'exceljs'
import sharp from 'sharp'
import { NextResponse } from 'next/server'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveWorkshopLocale } from '@/i18n/locale-from-request'
import {
  getDailyProfitReport,
  getJobProfitReport,
  getProfitCashFlowReport,
} from '@/features/salaries/Actions/profitActions'
import { buildJobReferentialModel } from '@/features/salaries/Lib/planilla'
import { expenseCategories } from '@/features/expenses/Schema/expenseSchema'
import { addDaysIso, isValidIsoDate, todayIso } from '@/features/salaries/Lib/salaryPeriod'
import {
  loadPrintLogo,
  PRINT_LOGO_SETTING_KEYS,
  resolvePrintLogoPath,
} from '@/features/reports/Lib/printLogo'

export async function GET(request: Request) {
  const ctx = await getAuthContext()
  if (!ctx || !ctx.isAdmin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const url = new URL(request.url)
  const requestedFrom = url.searchParams.get('from') ?? ''
  const requestedTo = url.searchParams.get('to') ?? ''
  const from = isValidIsoDate(requestedFrom) ? requestedFrom : addDaysIso(todayIso(), -30)
  const to = isValidIsoDate(requestedTo) ? requestedTo : todayIso()
  if (from > to) {
    return NextResponse.json({ error: 'Invalid date range' }, { status: 400 })
  }

  const [locale, logoSettingRows, cashResult, jobsResult, dailyResult] = await Promise.all([
    resolveWorkshopLocale(),
    db.appSetting.findMany({
      where: {
        organizationId: ctx.organizationId,
        key: { in: [...PRINT_LOGO_SETTING_KEYS] },
      },
      select: { key: true, value: true },
    }),
    getProfitCashFlowReport({ startDate: from, endDate: to }),
    getJobProfitReport({ startDate: from, endDate: to }),
    getDailyProfitReport({ startDate: from, endDate: to }).catch(() => ({
      success: false as const,
      data: null,
    })),
  ])

  if (!cashResult.success || !cashResult.data || !jobsResult.success || !jobsResult.data) {
    return NextResponse.json({ error: 'Report unavailable' }, { status: 400 })
  }

  const t = await getTranslations({ locale, namespace: 'common.salaries' })
  const tExpenses = await getTranslations({ locale, namespace: 'expenses' })
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Frembol'
  workbook.created = new Date()

  const categoryLabel = (value: string) =>
    (expenseCategories as readonly string[]).includes(value)
      ? tExpenses(`categories.${value}`)
      : value
  const methodLabel = (value: string | null) => {
    if (!value) return '-'
    return (['cash', 'transfer', 'card', 'qr', 'other'] as readonly string[]).includes(value)
      ? tExpenses(`paymentMethods.${value}`)
      : value
  }
  const typeLabel = (type: string, detail?: string) =>
    type === 'payment'
      ? t('cobro')
      : type === 'inventory'
        ? detail?.trim().startsWith('Abono')
          ? t('inventoryPayment')
          : t('inventoryPurchasesPaid')
        : t('operatingExpenses')
  const statusLabel = (tone: 'pending' | 'partial' | 'paid') =>
    t(tone === 'paid' ? 'paidStatus' : tone === 'partial' ? 'partial' : 'pending')

  const cash = workbook.addWorksheet(t('cashFlow'))
  cash.columns = [
    { header: t('date'), key: 'date', width: 14 },
    { header: t('type'), key: 'type', width: 20 },
    { header: t('orderNumber'), key: 'order', width: 18 },
    { header: t('customer'), key: 'customer', width: 26 },
    { header: t('detail'), key: 'detail', width: 44 },
    { header: t('person'), key: 'person', width: 20 },
    { header: tExpenses('paymentMethod'), key: 'method', width: 16 },
    { header: t('cobro'), key: 'income', width: 16 },
    { header: t('expenseAmountColumn'), key: 'expense', width: 16 },
    { header: t('netUtility'), key: 'net', width: 16 },
  ]
  cash.getRow(1).font = { bold: true }

  for (const event of cashResult.data.events) {
    const items = event.items.map((item) => `${item.name} ×${item.quantity}`).join(', ')
    const isAbono = event.type === 'inventory' && event.detail?.trim().startsWith('Abono')
    const detail =
      event.type === 'payment'
        ? event.detail || '-'
        : event.type === 'inventory'
          ? [
              isAbono ? event.detail : '',
              event.supplier,
              event.documentNumber,
              items || (isAbono ? '' : event.detail),
            ]
              .filter(Boolean)
              .join(' · ') || '-'
          : [event.category ? categoryLabel(event.category) : '', event.detail]
              .filter(Boolean)
              .join(' · ') || '-'
    const income = event.type === 'payment' ? event.amount : 0
    const expense = event.type === 'payment' ? 0 : event.amount
    cash.addRow({
      date: event.date,
      type: typeLabel(event.type, event.detail),
      order: event.orderNumber ?? '',
      customer: event.customer,
      detail,
      person: event.person?.trim() || t('unassigned'),
      method: methodLabel(event.paymentMethod),
      income,
      expense,
      net: income - expense,
    })
  }
  cash.addRow({
    date: t('totals'),
    type: '',
    order: '',
    customer: '',
    detail: '',
    person: '',
    method: '',
    income: cashResult.data.totals.received,
    expense: cashResult.data.totals.expenses,
    net: cashResult.data.totals.net,
  })
  const cashTotalRow = cash.lastRow
  if (cashTotalRow) cashTotalRow.font = { bold: true }
  for (const column of ['H', 'I', 'J']) {
    cash.getColumn(column).numFmt = '#,##0.00'
  }

  const referential = buildJobReferentialModel(jobsResult.data.rows, {
    money: (value) => value.toFixed(2),
    date: (value) => value,
    statusLabel,
    manualPaidMemo: t('manualPaidMemo'),
  })
  const orders = workbook.addWorksheet(t('jobUtilityTitle'))
  orders.columns = [
    { header: t('date'), key: 'date', width: 14 },
    { header: t('orderNumber'), key: 'order', width: 18 },
    { header: t('customer'), key: 'customer', width: 26 },
    { header: t('vehicle'), key: 'vehicle', width: 28 },
    { header: t('laborDetail'), key: 'labor', width: 16 },
    { header: t('planillaPm'), key: 'partsCharged', width: 16 },
    { header: t('materialUsed'), key: 'materialsCost', width: 16 },
    { header: t('jobUtility'), key: 'utility', width: 16 },
    { header: t('paid'), key: 'paid', width: 14 },
    { header: t('credit'), key: 'credit', width: 14 },
    { header: t('status'), key: 'status', width: 16 },
    { header: t('detail'), key: 'note', width: 36 },
  ]
  orders.getRow(1).font = { bold: true }
  for (const row of referential.rows) {
    orders.addRow({
      date: row.dateKey,
      order: row.orderNumber,
      customer: row.customer,
      vehicle: row.vehicle,
      labor: Number(row.labor),
      partsCharged: Number(row.partsCharged),
      materialsCost: Number(row.materialsCost),
      utility: Number(row.utility),
      paid: Number(row.paid),
      credit: Number(row.credit),
      status: row.status,
      note: [row.materials, row.manualPaidMemo].filter(Boolean).join('\n'),
    })
  }
  for (const column of ['E', 'F', 'G', 'H', 'I', 'J']) {
    orders.getColumn(column).numFmt = '#,##0.00'
  }
  orders.getColumn('L').alignment = { wrapText: true, vertical: 'top' }

  const workers = workbook.addWorksheet(t('salaries'))
  workers.columns = [
    { header: t('date'), key: 'date', width: 14 },
    { header: t('employee'), key: 'name', width: 28 },
    { header: t('dailyCost'), key: 'dailyCost', width: 16 },
  ]
  workers.getRow(1).font = { bold: true }
  if (dailyResult.success && dailyResult.data) {
    for (const day of dailyResult.data.days) {
      for (const worker of day.workers) {
        workers.addRow({ date: day.date, name: worker.name, dailyCost: worker.dailyCost })
      }
    }
  }
  workers.getColumn('C').numFmt = '#,##0.00'

  const materials = workbook.addWorksheet(t('materialsDetail'))
  materials.columns = [
    { header: t('date'), key: 'date', width: 14 },
    { header: t('orderNumber'), key: 'order', width: 18 },
    { header: t('customer'), key: 'customer', width: 26 },
    { header: t('materialsDetail'), key: 'name', width: 32 },
    { header: t('quantity'), key: 'quantity', width: 10 },
    { header: t('unitCost'), key: 'unitCost', width: 16 },
    { header: t('totalCost'), key: 'totalCost', width: 16 },
  ]
  materials.getRow(1).font = { bold: true }
  if (dailyResult.success && dailyResult.data) {
    for (const day of dailyResult.data.days) {
      for (const job of day.jobs) {
        for (const part of job.parts) {
          materials.addRow({
            date: day.date,
            order: job.orderNumber,
            customer: job.customer,
            name: part.name,
            quantity: part.quantity,
            unitCost: part.unitCost,
            totalCost: part.unitCost * part.quantity,
          })
        }
      }
    }
  }
  for (const column of ['F', 'G']) materials.getColumn(column).numFmt = '#,##0.00'

  try {
    const settingsMap = Object.fromEntries(
      logoSettingRows.map((setting) => [setting.key, setting.value])
    )
    const logoPath = await resolvePrintLogoPath(ctx.organizationId, settingsMap)
    const logoFile = await loadPrintLogo(logoPath)
    if (logoFile) {
      let logoBuffer = logoFile.buffer
      let extension = logoFile.extension
      if (!['png', 'jpeg', 'gif'].includes(extension)) {
        logoBuffer = await sharp(logoBuffer).png().toBuffer()
        extension = 'png'
      }
      const meta = await sharp(logoBuffer).metadata()
      const ratio = meta.width && meta.height ? meta.width / meta.height : 1
      let width = 96
      let height = width / ratio
      if (height > 56) {
        height = 56
        width = height * ratio
      }
      const imageId = workbook.addImage({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        buffer: logoBuffer as any,
        extension: extension as 'png' | 'jpeg' | 'gif',
      })
      workbook.eachSheet((sheet) => {
        sheet.spliceRows(1, 0, [], [], [], [])
        sheet.addImage(imageId, {
          tl: { col: 0.15, row: 0.1 },
          ext: { width, height },
          editAs: 'oneCell',
        })
      })
    }
  } catch {
    // A logo that cannot be read must not stop the workbook from downloading.
  }

  const buffer = await workbook.xlsx.writeBuffer()
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="rentabilidad-${from}-${to}.xlsx"`,
      'Cache-Control': 'no-store, max-age=0, must-revalidate',
    },
  })
}
