import React from 'react'
import { readFile } from 'fs/promises'
import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveWorkshopLocale } from '@/i18n/locale-from-request'
import { formatCurrency, formatDateForPdf } from '@/lib/format'
import { resolveUploadPath } from '@/lib/resolve-upload-path'
import { resolveCurrencyCode, resolveCurrencyFormat } from '@/lib/currencies'
import { getJobProfitReport } from '@/features/salaries/Actions/profitActions'
import { getExpenses } from '@/features/expenses/Actions/expenseActions'
import { expenseCategories } from '@/features/expenses/Schema/expenseSchema'
import { addDaysIso, isValidIsoDate, todayIso } from '@/features/salaries/Lib/salaryPeriod'
import { buildPlanillaModel } from '@/features/salaries/Lib/planilla'
import { ProfitPlanillaPdf } from '@/features/salaries/Pdf/ProfitPlanillaPdf'
import { getCachedPdf, pdfCacheKey, setCachedPdf } from '@/lib/pdf-cache'


async function loadLogo(path: string | undefined) {
  if (!path) return undefined
  try {
    const buffer = await readFile(resolveUploadPath(path))
    const extension = path.split('.').pop()?.toLowerCase()
    const mime =
      extension === 'png'
        ? 'image/png'
        : extension === 'webp'
          ? 'image/webp'
          : extension === 'svg'
            ? 'image/svg+xml'
            : 'image/jpeg'
    return `data:${mime};base64,${buffer.toString('base64')}`

  } catch {
    return undefined
  }
}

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

  const [settings, locale, recipientsSetting, jobsResult, expensesResult] = await Promise.all([
    db.appSetting.findMany({
      where: {
        organizationId: ctx.organizationId,
        key: {
          in: [
            'workshop.name',
            'workshop.logo',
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
      where: { organizationId: ctx.organizationId, isActive: true },
      select: { name: true },
      orderBy: { name: 'asc' },
    }),
    getJobProfitReport({ startDate: from, endDate: to }),
    getExpenses({ from, to }),
  ])

  if (!jobsResult.success || !jobsResult.data) {
    return NextResponse.json({ error: 'Report unavailable' }, { status: 400 })
  }

  const settingsMap = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]))
  const cacheKey = pdfCacheKey({
    organizationId: ctx.organizationId,
    from,
    to,
    locale,
    settingsMap,
    recipients: recipientsSetting,
    rows: jobsResult.data.rows,
    expenses:
      expensesResult.success && expensesResult.data
        ? { expenses: expensesResult.data.expenses, total: expensesResult.data.total }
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
  const logoDataUri = await loadLogo(settingsMap['workshop.logo'])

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
        amount: expense.amount,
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
    expensesTotal:
      expensesResult.success && expensesResult.data ? expensesResult.data.total : 0,
    expenses: planillaExpenses,
  })

  const element = React.createElement(ProfitPlanillaPdf, {
    workshopName: settingsMap['workshop.name'] || 'Frembol',
    logoDataUri,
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
      expenseCategory: tExpenses('category'),
      expenseDescription: tExpenses('descriptionLabel'),
      expenseMethod: tExpenses('paymentMethod'),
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

















