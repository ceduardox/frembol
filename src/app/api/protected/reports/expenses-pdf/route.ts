import React from 'react'
import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveWorkshopLocale } from '@/i18n/locale-from-request'
import { formatCurrency, formatDateForPdf } from '@/lib/format'
import { resolveCurrencyCode, resolveCurrencyFormat } from '@/lib/currencies'
import { getExpenses } from '@/features/expenses/Actions/expenseActions'
import {
  getInventoryPurchases,
  getPayables,
} from '@/features/expenses/Actions/purchaseActions'
import { expenseCategories } from '@/features/expenses/Schema/expenseSchema'
import {
  ExpensesPdf,
  type ExpensesPdfPaymentRow,
  type ExpensesPdfPurchaseRow,
  type ExpensesPdfRow,
} from '@/features/expenses/Components/ExpensesPdf'
import { addDaysIso, isValidIsoDate, todayIso } from '@/features/salaries/Lib/salaryPeriod'
import { getCachedPdf, pdfCacheKey, setCachedPdf } from '@/lib/pdf-cache'

export async function GET(request: Request) {
  const ctx = await getAuthContext()
  if (!ctx) {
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
  const spentBy = (url.searchParams.get('spentBy') ?? '').trim().slice(0, 120)

  const [result, purchasesResult, payablesResult, settings, locale] = await Promise.all([
    getExpenses({ from, to, spentBy: spentBy || undefined }),
    getInventoryPurchases({ from, to, spentBy: spentBy || undefined }).catch(() => ({
      success: false as const,
      data: null,
    })),
    getPayables().catch(() => ({ success: false as const, data: null })),
    db.appSetting.findMany({
      where: {
        organizationId: ctx.organizationId,
        key: {
          in: [
            'workshop.name',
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
  ])
  if (!result.success || !result.data) {
    return NextResponse.json({ error: result.error || 'Report unavailable' }, { status: 400 })
  }
  const purchasesData =
    purchasesResult.success && purchasesResult.data
      ? purchasesResult.data
      : { purchases: [], total: 0, paidTotal: 0, payments: [] }

  const settingsMap = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]))
  const cacheKey = pdfCacheKey({
    renderer: 'expenses-v3',
    organizationId: ctx.organizationId,
    from,
    to,
    spentBy,
    locale,
    settingsMap,
    expenses: result.data.expenses,
    total: result.data.total,
    purchases: purchasesData,
    payables: payablesResult.success && payablesResult.data ? payablesResult.data.totals : null,
  })
  const cached = getCachedPdf(cacheKey)
  if (cached) {
    return new NextResponse(new Uint8Array(cached), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="gastos-${from}-${to}.pdf"`,
        'Cache-Control': 'no-store, max-age=0, must-revalidate',
      },
    })
  }
  const currencyCode = resolveCurrencyCode(settingsMap['workshop.currencyCode'])
  const currencyFormat = resolveCurrencyFormat(settingsMap['workshop.currencyFormat'])
  const t = await getTranslations({ locale, namespace: 'expenses' })
  const common = await getTranslations({ locale, namespace: 'common.salaries' })

  const money = (value: number) => formatCurrency(value, currencyCode, currencyFormat)
  const date = (value: string) =>
    formatDateForPdf(
      `${value.slice(0, 10)}T12:00:00`,
      settingsMap['workshop.dateFormat'],
      settingsMap['workshop.timezone']
    )
  const categoryLabel = (value: string) =>
    (expenseCategories as readonly string[]).includes(value) ? t(`categories.${value}`) : value
  const methodLabel = (value: string | null) =>
    value
      ? (['cash', 'transfer', 'card', 'qr', 'other'] as readonly string[]).includes(value)
        ? t(`paymentMethods.${value}`)
        : value
      : '-'
  const statusLabel = (purchase: {
    status: string
    paymentStatus: string
    overdue: boolean
  }) =>
    purchase.status === 'voided'
      ? t('voided')
      : purchase.paymentStatus === 'paid'
        ? common('paidStatus')
        : purchase.paymentStatus === 'partial'
          ? common('partial')
          : purchase.overdue
            ? common('overdue')
            : common('pending')

  const rows: ExpensesPdfRow[] = [...result.data.expenses]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((expense) => ({
      date: date(expense.date),
      category: categoryLabel(expense.category),
      description: expense.description || '-',
      method: methodLabel(expense.paymentMethod),
      spentBy: expense.spentBy || '-',
      receipt: expense.receiptUrl ? common('receiptYes') : '-',
      amount: money(expense.amount),
    }))
  const postedPurchases = purchasesData.purchases.filter(
    (purchase) => purchase.status === 'posted'
  )
  const purchaseRows: ExpensesPdfPurchaseRow[] = [...postedPurchases]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((purchase) => ({
      date: date(purchase.date),
      supplier:
        [purchase.supplier, purchase.documentNumber].filter(Boolean).join(' · ') || '-',
      products: purchase.items.map((item) => `${item.name} ×${item.quantity}`).join(', ') || '-',
      total: money(purchase.amount),
      paid: money(purchase.paidAmount),
      balance: money(purchase.balance),
      status: statusLabel(purchase),
    }))
  const paymentRows: ExpensesPdfPaymentRow[] = (purchasesData.payments ?? [])
    .slice()
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map((payment) => ({
      date: date(payment.dateKey),
      supplier: [payment.supplier, payment.documentNumber].filter(Boolean).join(' · ') || '-',
      products: payment.products || '-',
      method: methodLabel(payment.paymentMethod),
      spentBy: payment.spentBy || '-',
      amount: money(payment.amount),
    }))
  const purchasesAmount = Number(purchasesData.total ?? 0)
  const paidPurchases = Number(purchasesData.paidTotal ?? 0)
  const purchasesPaidListed = postedPurchases.reduce((sum, p) => sum + p.paidAmount, 0)
  const purchasesBalanceListed = postedPurchases.reduce((sum, p) => sum + p.balance, 0)
  const payableTotal =
    payablesResult.success && payablesResult.data ? payablesResult.data.totals.total : 0

  const element = React.createElement(ExpensesPdf, {
    workshopName: settingsMap['workshop.name'] || 'Frembol',
    workshopAddress: settingsMap['workshop.address'] || '',
    workshopPhone: settingsMap['workshop.phone'] || '',
    rangeLabel: `${date(from)} - ${date(to)}`,
    generatedLabel: date(todayIso()),
    rows,
    purchases: purchaseRows,
    payments: paymentRows,
    totals: {
      amount: money(result.data.total),
      purchasesAmount: money(purchasesAmount),
      paidPurchases: money(paidPurchases),
      purchasesPaidListed: money(purchasesPaidListed),
      purchasesBalanceListed: money(purchasesBalanceListed),
      purchasesCount: String(postedPurchases.length),
      paymentsCount: String(paymentRows.length),
      payable: money(payableTotal),
      disbursed: money(result.data.total + paidPurchases),
    },
    labels: {
      title: common('expenses'),
      range: common('date'),
      generated: common('generated'),
      total: t('total'),
      operating: t('operatingTotal'),
      purchases: t('inventoryTab'),
      paidPurchases: t('paidPurchases'),
      purchasesPayments: t('purchasesPayments'),
      totalDisbursed: t('totalDisbursed'),
      payable: t('payable'),
      supplier: t('supplier'),
      products: t('product'),
      date: t('date'),
      category: t('category'),
      description: t('descriptionLabel'),
      method: t('paymentMethod'),
      spentBy: t('spentBy'),
      receipt: t('receipt'),
      amount: t('amount'),
      paid: t('paid'),
      balance: t('balance'),
      status: t('status'),
      empty: t('empty'),
      footer: common('historyFooter'),
    },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = new Uint8Array(await renderToBuffer(element as any))
  setCachedPdf(cacheKey, buffer)
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="gastos-${from}-${to}.pdf"`,
      'Cache-Control': 'no-store, max-age=0, must-revalidate',
    },
  })
}
