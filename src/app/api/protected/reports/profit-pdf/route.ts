import React from 'react'
import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveWorkshopLocale } from '@/i18n/locale-from-request'
import { formatCurrency, formatDateForPdf } from '@/lib/format'
import { resolveCurrencyCode, resolveCurrencyFormat } from '@/lib/currencies'
import {
  getJobProfitReport,
  getProfitCashFlowReport,
} from '@/features/salaries/Actions/profitActions'
import { expenseCategories } from '@/features/expenses/Schema/expenseSchema'
import { addDaysIso, isValidIsoDate, todayIso } from '@/features/salaries/Lib/salaryPeriod'
import {
  buildCashFlowModel,
  buildJobReferentialModel,
} from '@/features/salaries/Lib/planilla'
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

  const [settings, locale, recipientsSetting, cashResult, jobsResult] = await Promise.all([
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
    getProfitCashFlowReport({ startDate: from, endDate: to }),
    getJobProfitReport({ startDate: from, endDate: to }),
  ])

  if (!cashResult.success || !cashResult.data || !jobsResult.success || !jobsResult.data) {
    return NextResponse.json({ error: 'Report unavailable' }, { status: 400 })
  }

  const settingsMap = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]))
  const logoPath = await resolvePrintLogoPath(ctx.organizationId, settingsMap)
  const logoFile = await loadPrintLogo(logoPath)
  const cacheKey = pdfCacheKey({
    renderer: 'planilla-v23',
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
    cashFlow: cashResult.data,
    jobs: jobsResult.data.rows,
    hiddenColumns,
  })
  const cached = getCachedPdf(cacheKey)
  if (cached) {
    return new NextResponse(new Uint8Array(cached), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="rentabilidad-${from}-${to}.pdf"`,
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
  const categoryLabel = (category: string) =>
    (expenseCategories as readonly string[]).includes(category)
      ? tExpenses(`categories.${category}`)
      : category
  const methodLabel = (method: string | null) => {
    if (!method) return '-'
    return (['cash', 'transfer', 'card', 'qr', 'other'] as readonly string[]).includes(method)
      ? tExpenses(`paymentMethods.${method}`)
      : method
  }
  const statusLabel = (tone: 'pending' | 'partial' | 'paid') =>
    t(tone === 'paid' ? 'paidStatus' : tone === 'partial' ? 'partial' : 'pending')

  const model = buildCashFlowModel(cashResult.data.events, {
    unassignedLabel: t('unassigned'),
    paymentLabel: t('cobro'),
    operatingLabel: t('operatingExpenses'),
    inventoryLabel: t('inventoryPurchases'),
    categoryLabel,
    methodLabel,
    money,
    date,
    dayLabel: (isoDate) =>
      new Intl.DateTimeFormat(locale, { weekday: 'long' })
        .format(new Date(`${isoDate}T12:00:00`))
        .toUpperCase(),
  })
  const jobsModel = buildJobReferentialModel(jobsResult.data.rows, {
    money,
    date,
    statusLabel,
    manualPaidMemo: t('manualPaidMemo'),
  })

  const element = React.createElement(ProfitPlanillaPdf, {
    workshopName: settingsMap['workshop.name'] || 'Frembol',
    logoDataUri,
    pageSize,
    textScale,
    rangeLabel: `${date(from)} - ${date(to)}`,
    generatedLabel: date(todayIso()),
    days: model.days,
    totals: {
      received: model.totals.received,
      operating: model.totals.operating,
      inventory: model.totals.inventory,
      expenses: model.totals.expenses,
      net: model.totals.net,
    },
    receivable: {
      total: money(cashResult.data.receivables.total),
      count: cashResult.data.receivables.count,
    },
    payable: {
      total: money(cashResult.data.payables.total),
      overdue: money(cashResult.data.payables.overdue),
      count: cashResult.data.payables.count,
    },
    jobs: jobsModel,
    hiddenColumns,
    labels: {
      title: t('cashFlow'),
      subtitle: t('cashFlowSubtitle'),
      date: t('date'),
      type: t('type'),
      orderNumber: t('orderNumber'),
      customer: t('customer'),
      detail: t('detail'),
      person: t('person'),
      method: tExpenses('paymentMethod'),
      income: t('cobro'),
      expense: t('expenseAmountColumn'),
      net: t('netUtility'),
      totals: t('totals'),
      generated: t('generated'),
      footer: t('historyFooter'),
      empty: t('planillaEmpty'),
      received: t('cobro'),
      operating: t('operatingExpenses'),
      inventory: t('inventoryPurchasesPaid'),
      receivable: t('receivable'),
      payable: t('payable'),
      overdue: t('overdue'),
      cashBasisNote: t('cashBasisNote'),
      referentialTitle: t('jobUtilityTitle'),
      referentialNote: t('jobUtilityNote'),
      referentialEmpty: t('planillaEmpty'),
      labor: t('laborDetail'),
      partsCharged: t('planillaPm'),
      materialUsed: t('materialUsed'),
      jobUtility: t('jobUtility'),
      paid: t('paid'),
      credit: t('credit'),
      status: t('status'),
      pending: t('pending'),
      partial: t('partial'),
      paidStatus: t('paidStatus'),
      manualPaidMemo: t('manualPaidMemo'),
    },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = new Uint8Array(await renderToBuffer(element as any))
  setCachedPdf(cacheKey, buffer)
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="rentabilidad-${from}-${to}.pdf"`,
      'Cache-Control': 'no-store, max-age=0, must-revalidate',
    },
  })
}
