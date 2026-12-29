import React from 'react'
import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveWorkshopLocale } from '@/i18n/locale-from-request'
import { formatCurrency, formatDateForPdf } from '@/lib/format'
import { resolveCurrencyCode, resolveCurrencyFormat } from '@/lib/currencies'
import { getJobProfitReport } from '@/features/salaries/Actions/profitActions'
import { getExpenses } from '@/features/expenses/Actions/expenseActions'
import { getInventoryPurchases } from '@/features/expenses/Actions/purchaseActions'
import { expenseCategories } from '@/features/expenses/Schema/expenseSchema'
import { addDaysIso, isValidIsoDate, todayIso } from '@/features/salaries/Lib/salaryPeriod'
import { buildPlanillaModel } from '@/features/salaries/Lib/planilla'
import { ProfitPlanillaPdf } from '@/features/salaries/Pdf/ProfitPlanillaPdf'
import { getCachedPdf, pdfCacheKey, setCachedPdf } from '@/lib/pdf-cache'
import { loadPrintLogo, resolvePrintLogoPath } from '@/features/reports/Lib/printLogo'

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
  const hiddenColumns = (url.searchParams.get('hidden') ?? '')
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean)
    .slice(0, 100)
  const pageSize = url.searchParams.get('pageSize') === 'letter' ? 'letter' : 'legal'
  const textSizeParam = url.searchParams.get('textSize')
  const textSize =
    textSizeParam === 'xs' ||
    textSizeParam === 'small' ||
    textSizeParam === 'large' ||
    textSizeParam === 'xl'
      ? textSizeParam
      : 'normal'
  const textScale =
    textSize === 'xs'
      ? 0.7
      : textSize === 'small'
        ? 0.85
        : textSize === 'large'
          ? 1.25
          : textSize === 'xl'
            ? 1.45
            : 1

  const [settings, locale, recipientsSetting, jobsResult, expensesResult, purchasesResult] = await Promise.all([
    db.appSetting.findMany({
      where: {
        organizationId: ctx.organizationId,
        key: {
          in: [
            'workshop.name',
            'workshop.logo',
            'work_order.activeDesign',
            'work_order.logo',
            'work_order.headerStyle',
            'workshop.address',
            'workshop.phone',
            'workshop.currencyCode',
            'workshop.currencyFormat',
            'workshop.dateFormat',
            'workshop.timezone',
          ],
        },
      },
      select: { key: true, value: true },
    }),
    resolveWorkshopLocale(),
    db.paymentRecipient.findMany({
      where: { organizationId: ctx.organizationId, isActive: true, canReceive: true },
      select: { name: true },
      orderBy: { name: 'asc' },
    }),
    getJobProfitReport({ startDate: from, endDate: to }),
    getExpenses({ from, to }),
    getInventoryPurchases({ from, to }).catch(() => ({
      success: false as const,
      data: null,
    })),
  ])

  if (!jobsResult.success || !jobsResult.data) {
    return NextResponse.json({ error: 'Report unavailable' }, { status: 400 })
  }

  const settingsMap = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]))
  const logoPath = await resolvePrintLogoPath(ctx.organizationId, settingsMap)
  const logoFile = await loadPrintLogo(logoPath)
  const cacheKey = pdfCacheKey({
    renderer: 'planilla-v21',
    organizationId: ctx.organizationId,
    from,
    to,
    pageSize,
    textScale,
    locale,
    settingsMap,
    logoPath,
    logo: logoFile
      ? `${logoFile.buffer.length}:${logoFile.buffer.subarray(0, 32).toString('hex')}`
      : '',
    recipients: recipientsSetting,
    rows: jobsResult.data.rows,
    expenses:
      expensesResult.success && expensesResult.data
        ? { expenses: expensesResult.data.expenses, total: expensesResult.data.total }
        : null,
    purchases:
      purchasesResult.success && purchasesResult.data
        ? { purchases: purchasesResult.data.purchases, total: purchasesResult.data.total }
        : null,
    hiddenColumns,
  })
  const cached = getCachedPdf(cacheKey)
  if (cached) {
    return new NextResponse(new Uint8Array(cached), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="planilla-${from}-${to}.pdf"`,
        'Cache-Control': 'no-store, max-age=0, must-revalidate',
      },
    })
  }
  const logoDataUri = logoFile?.dataUri

  const currencyCode = resolveCurrencyCode(settingsMap['workshop.currencyCode'])
  const currencyFormat = resolveCurrencyFormat(settingsMap['workshop.currencyFormat'])
  const t = await getTranslations({ locale, namespace: 'common.salaries' })
  const tExpenses = await getTranslations({ locale, namespace: 'expenses' })
  const money = (value: number) =>
    formatCurrency(value, currencyCode, currencyFormat, {
      trimZeroDecimals: true,
      hideCurrency: true,
    })
  const date = (value: string) =>
    formatDateForPdf(
      `${value.slice(0, 10)}T12:00:00`,
      settingsMap['workshop.dateFormat'],
      settingsMap['workshop.timezone']
    )

  const expenseRows =
    expensesResult.success && expensesResult.data
      ? expensesResult.data.expenses.map((expense) => ({
          date: date(expense.date),
          category: (expenseCategories as readonly string[]).includes(expense.category)
            ? tExpenses(`categories.${expense.category}`)
            : expense.category,
          description: expense.description || '-',
          spentBy: expense.spentBy || '-',
          method: expense.paymentMethod
            ? (['cash', 'transfer', 'card', 'qr', 'other'] as readonly string[]).includes(
                expense.paymentMethod
              )
              ? tExpenses(`paymentMethods.${expense.paymentMethod}`)
              : expense.paymentMethod
            : '-',
          amount: money(expense.amount),
        }))
      : []


  const planillaExpenses = expensesResult.success && expensesResult.data
    ? expensesResult.data.expenses.map((expense) => ({
        date: expense.date.slice(0, 10),
        category: (expenseCategories as readonly string[]).includes(expense.category)
          ? tExpenses(`categories.${expense.category}`)
          : expense.category,
        description: expense.description ?? '',
        spentBy: expense.spentBy ?? '',
        amount: expense.amount,
        kind: 'operating' as const,
      }))
    : []
  const planillaPurchases =
    purchasesResult.success && purchasesResult.data
      ? purchasesResult.data.purchases
          .filter((purchase) => purchase.status === 'posted')
          .map((purchase) => ({
            date: purchase.date.slice(0, 10),
            category: t('inventoryPurchases'),
            description: [
              purchase.supplier,
              purchase.documentNumber,
              purchase.items.map((item) => `${item.name} ×${item.quantity}`).join(', '),
            ]
              .filter(Boolean)
              .join(' · '),
            spentBy: purchase.spentBy ?? '',
            amount: purchase.amount,
            kind: 'inventory' as const,
          }))
      : []
  const model = buildPlanillaModel(jobsResult.data.rows, {
    configuredRecipients: recipientsSetting.map((recipient) => recipient.name),
    unassignedLabel: t('unassigned'),
    money,
    date,
    dayLabel: (isoDate) =>
      new Intl.DateTimeFormat(locale, { weekday: 'long' })
        .format(new Date(`${isoDate}T12:00:00`))
        .toUpperCase(),
    statusLabel: (tone) =>
      t(tone === 'paid' ? 'paidStatus' : tone === 'partial' ? 'partial' : 'pending'),
    dayExpensesLabel: t('dayExpenses'),
    expensesTotal:
      expensesResult.success && expensesResult.data ? expensesResult.data.total : 0,
    expenses: planillaExpenses,
    purchases: planillaPurchases,
  })

  const element = React.createElement(ProfitPlanillaPdf, {
    workshopName: settingsMap['workshop.name'] || 'Frembol',
    logoDataUri,
    pageSize,
    textScale,
    rangeLabel: `${date(from)} - ${date(to)}`,
    generatedLabel: date(todayIso()),
    days: model.days,
    recipients: model.recipients,
    hiddenColumns,
    expenses: expenseRows,
    totals: model.totals,
    labels: {
      title: t('planillaTitle'),
      subtitle: t('planillaSubtitle'),
      date: t('date'),
      customer: t('customer'),
      detail: t('detail'),
      pu: t('planillaPu'),
      materials: t('materials'),
      pm: t('planillaPm'),
      utility: t('utility'),
      orderNumber: t('orderNumber'),
      amount: t('workAmount'),
      paid: t('paid'),
      credit: t('credit'),
      status: t('status'),
      cash: t('cash'),
      receivedBy: t('receivedBy'),
      receivedByDetail: t('receivedByDetail'),
      totals: t('totals'),
      generated: t('generated'),
      footer: t('historyFooter'),
      empty: t('planillaEmpty'),
      pending: t('pending'),
      partial: t('partial'),
      paidStatus: t('paidStatus'),
      expenses: t('expenses'),
      netUtility: t('netUtility'),
      expensesColumn: t('expensesColumn'),
      expenseAmountColumn: t('expenseAmountColumn'),
      spentBy: t('spentBy'),
      expenseCategory: tExpenses('category'),
      expenseDescription: tExpenses('descriptionLabel'),
      expenseMethod: tExpenses('paymentMethod'),
      expenseSpentBy: tExpenses('spentBy'),
      expenseAmount: tExpenses('amount'),
    },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = new Uint8Array(await renderToBuffer(element as any))
  setCachedPdf(cacheKey, buffer)
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="planilla-${from}-${to}.pdf"`,
      'Cache-Control': 'no-store, max-age=0, must-revalidate',
    },
  })
}

















