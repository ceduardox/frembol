import ExcelJS from 'exceljs'
import sharp from 'sharp'
import { NextResponse } from 'next/server'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveWorkshopLocale } from '@/i18n/locale-from-request'
import { getDailyProfitReport, getJobProfitReport } from '@/features/salaries/Actions/profitActions'
import { getExpenses } from '@/features/expenses/Actions/expenseActions'
import { getInventoryPurchases } from '@/features/expenses/Actions/purchaseActions'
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

  const result = await getDailyProfitReport({ startDate: from, endDate: to })
  if (!result.success || !result.data) {
    return NextResponse.json({ error: result.error || 'Report unavailable' }, { status: 400 })
  }

  const [locale, logoSettingRows, jobsResult, expensesResult, purchasesResult] =
    await Promise.all([
      resolveWorkshopLocale(),
      db.appSetting.findMany({
        where: {
          organizationId: ctx.organizationId,
          key: { in: [...PRINT_LOGO_SETTING_KEYS] },
        },
        select: { key: true, value: true },
      }),
      getJobProfitReport({ startDate: from, endDate: to }),
      getExpenses({ from, to }).catch(() => ({ success: false as const, data: null })),
      getInventoryPurchases({ from, to }).catch(() => ({
        success: false as const,
        data: null,
      })),
    ])
  const t = await getTranslations({ locale, namespace: 'common.salaries' })
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Frembol'
  workbook.created = new Date()

  const daySummary = new Map<
    string,
    {
      date: string
      jobs: number
      revenue: number
      materials: number
      operating: number
      purchases: number
    }
  >()
  const ensureSummaryDay = (date: string) => {
    let day = daySummary.get(date)
    if (!day) {
      day = {
        date,
        jobs: 0,
        revenue: 0,
        materials: 0,
        operating: 0,
        purchases: 0,
      }
      daySummary.set(date, day)
    }
    return day
  }
  if (jobsResult.success && jobsResult.data) {
    for (const job of jobsResult.data.rows) {
      const day = ensureSummaryDay(job.date)
      day.jobs += 1
      day.revenue += job.workAmount
      day.materials += job.parts
        .filter((part) => part.showInPdf !== false)
        .reduce((sum, part) => sum + part.unitCost * part.quantity, 0)
    }
  }
  if (expensesResult.success && expensesResult.data) {
    for (const expense of expensesResult.data.expenses) {
      const day = ensureSummaryDay(expense.date.slice(0, 10))
      day.operating += expense.amount
    }
  }
  if (purchasesResult.success && purchasesResult.data) {
    for (const purchase of purchasesResult.data.purchases) {
      if (purchase.status !== 'posted') continue
      const day = ensureSummaryDay(purchase.date.slice(0, 10))
      day.purchases += purchase.amount
    }
  }
  const summaryDays = [...daySummary.values()].sort((a, b) =>
    a.date.localeCompare(b.date)
  )
  const summaryTotals = summaryDays.reduce(
    (sum, day) => ({
      jobs: sum.jobs + day.jobs,
      revenue: sum.revenue + day.revenue,
      materials: sum.materials + day.materials,
      operating: sum.operating + day.operating,
      purchases: sum.purchases + day.purchases,
      utility: sum.utility + day.revenue - day.operating - day.purchases,
    }),
    { jobs: 0, revenue: 0, materials: 0, operating: 0, purchases: 0, utility: 0 }
  )

  const summary = workbook.addWorksheet(t('dailyProfit'))
  summary.columns = [
    { header: t('date'), key: 'date', width: 14 },
    { header: t('jobs'), key: 'jobs', width: 10 },
    { header: t('cobro'), key: 'revenue', width: 16 },
    { header: t('materialUsed'), key: 'materials', width: 16 },
    { header: t('operatingExpenses'), key: 'operating', width: 18 },
    { header: t('inventoryPurchases'), key: 'purchases', width: 18 },
    { header: t('utility'), key: 'utility', width: 16 },
  ]
  summary.getRow(1).font = { bold: true }

  for (const day of summaryDays) {
    summary.addRow({
      date: day.date,
      jobs: day.jobs,
      revenue: day.revenue,
      materials: day.materials,
      operating: day.operating,
      purchases: day.purchases,
      utility: day.revenue - day.operating - day.purchases,
    })
  }
  summary.addRow({
    date: t('totals'),
    jobs: summaryTotals.jobs,
    revenue: summaryTotals.revenue,
    materials: summaryTotals.materials,
    operating: summaryTotals.operating,
    purchases: summaryTotals.purchases,
    utility: summaryTotals.utility,
  })
  const totalRow = summary.lastRow
  if (totalRow) totalRow.font = { bold: true }
  for (const column of ['C', 'D', 'E', 'F', 'G']) {
    summary.getColumn(column).numFmt = '#,##0.00'
  }

  const orders = workbook.addWorksheet(t('ordersTitle'))
  orders.columns = [
    { header: t('date'), key: 'date', width: 14 },
    { header: t('orderNumber'), key: 'order', width: 18 },
    { header: t('customer'), key: 'customer', width: 26 },
    { header: t('vehicle'), key: 'vehicle', width: 28 },
    { header: t('detail'), key: 'detail', width: 30 },
    { header: t('materialsDetail'), key: 'materials', width: 44 },
    { header: t('pu'), key: 'pu', width: 14 },
    { header: t('pm'), key: 'materialsCost', width: 14 },
    { header: t('workAmount'), key: 'workAmount', width: 16 },
    { header: t('paid'), key: 'paid', width: 14 },
    { header: t('credit'), key: 'credit', width: 14 },
    { header: t('jobUtility'), key: 'utility', width: 16 },
    { header: t('receivedBy'), key: 'receivedBy', width: 20 },
  ]
  orders.getRow(1).font = { bold: true }
  if (jobsResult.success && jobsResult.data) {
    for (const job of jobsResult.data.rows) {
      orders.addRow({
        date: job.date,
        order: job.orderNumber,
        customer: job.customer,
        vehicle: job.vehicle,
        detail: job.title,
        materials: job.parts
          .map(
            (part) =>
              `${part.name} ×${part.quantity} (${part.unitCost.toFixed(2)} c/u = ${(part.unitCost * part.quantity).toFixed(2)})`
          )
          .join('; '),
        pu: job.labor.length ? job.labor.map((line) => line.rate.toFixed(2)).join(' / ') : '—',
        materialsCost: job.partsCost,
        workAmount: job.workAmount,
        paid: job.paid,
        credit: job.credit,
        utility: job.utility,
        receivedBy: job.receivedBy || '—',
      })
    }
  }
  for (const column of ['H', 'I', 'J', 'K', 'L']) {
    orders.getColumn(column).numFmt = '#,##0.00'
  }

  const jobs = workbook.addWorksheet(t('jobs'))
  jobs.columns = [
    { header: t('date'), key: 'date', width: 14 },
    { header: 'O.T.', key: 'order', width: 18 },
    { header: t('customer'), key: 'customer', width: 26 },
    { header: t('vehicle'), key: 'vehicle', width: 28 },
    { header: t('materialsDetail'), key: 'materialsUsed', width: 36 },
    { header: t('workAmount'), key: 'revenue', width: 16 },
    { header: t('pm'), key: 'materials', width: 16 },
    { header: t('jobUtility'), key: 'utility', width: 16 },
  ]
  jobs.getRow(1).font = { bold: true }
  for (const day of result.data.days) {
    for (const job of day.jobs) {
      jobs.addRow({
        date: day.date,
        order: job.orderNumber,
        customer: job.customer,
        vehicle: job.vehicle,
        materialsUsed: job.materials,
        revenue: job.revenue,
        materials: job.partsCost,
        utility: Math.round((job.revenue - job.partsCost) * 100) / 100,
      })
    }
  }
  for (const column of ['F', 'G', 'H']) jobs.getColumn(column).numFmt = '#,##0.00'

  const workers = workbook.addWorksheet(t('salaries'))
  workers.columns = [
    { header: t('date'), key: 'date', width: 14 },
    { header: t('employee'), key: 'name', width: 28 },
    { header: t('dailyCost'), key: 'dailyCost', width: 16 },
  ]
  workers.getRow(1).font = { bold: true }
  for (const day of result.data.days) {
    for (const worker of day.workers) {
      workers.addRow({ date: day.date, name: worker.name, dailyCost: worker.dailyCost })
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
  for (const day of result.data.days) {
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
  for (const column of ['F', 'G']) materials.getColumn(column).numFmt = '#,##0.00'

  // Same logo the work order sheet prints, on every sheet of the workbook.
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

