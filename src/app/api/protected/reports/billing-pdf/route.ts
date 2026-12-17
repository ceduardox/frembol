import React from 'react'
import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveWorkshopLocale } from '@/i18n/locale-from-request'
import { formatCurrency, formatDateForPdf } from '@/lib/format'
import { resolveCurrencyCode, resolveCurrencyFormat } from '@/lib/currencies'
import { getBillingHistory } from '@/features/billing/Actions/billingActions'
import { deliveryState } from '@/features/billing/Lib/deliveryState'
import { BillingListPdf, type BillingPdfRow } from '@/features/billing/Components/BillingListPdf'
import { loadPrintLogo, resolvePrintLogoPath } from '@/features/reports/Lib/printLogo'

const KIND_LABEL_KEYS: Record<string, string> = {
  vehicle: 'kindMechanics',
  brakes: 'kindBrakes',
  wash: 'kindWash',
  parts: 'kindParts',
}

export async function GET(request: Request) {
  const ctx = await getAuthContext()
  if (!ctx) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const url = new URL(request.url)
  const search = (url.searchParams.get('search') ?? '').trim()
  const status = url.searchParams.get('status') ?? ''
  const delivery = url.searchParams.get('delivery') === 'unviewed' ? 'unviewed' : ''
  const completedOnly = url.searchParams.get('completed') === '1'
  const kindParam = url.searchParams.get('kind') ?? ''
  const jobKind = KIND_LABEL_KEYS[kindParam] ? kindParam : undefined
  const fromParam = url.searchParams.get('from') ?? ''
  const toParam = url.searchParams.get('to') ?? ''
  const from = /^\d{4}-\d{2}-\d{2}$/.test(fromParam) ? fromParam : undefined
  const to = /^\d{4}-\d{2}-\d{2}$/.test(toParam) ? toParam : undefined
  const selectedRecipientCols = url.searchParams
    .getAll('recipientCol')
    .map((value) => (value === '__unassigned__' ? '' : value))
    .slice(0, 50)
  const unassignedOnly = url.searchParams.get('unassigned') === '1'
  const sortBy = url.searchParams.get('sortBy') ?? ''
  const sortOrder = url.searchParams.get('sortOrder') === 'asc' ? 'asc' : 'desc'

  const [result, settings, locale] = await Promise.all([
    getBillingHistory({
      page: 1,
      pageSize: 2000,
      search,
      status,
      delivery,
      completedOnly,
      jobKind,
      from,
      to,
      unassigned: unassignedOnly,
      sortBy,
      sortOrder,
    }),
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
  ])

  if (!result.success || !result.data) {
    return NextResponse.json(
      { error: result.error || 'Report unavailable' },
      { status: 403 }
    )
  }

  const settingsMap = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]))
  const logoPath = await resolvePrintLogoPath(ctx.organizationId, settingsMap)
  const logoFile = await loadPrintLogo(logoPath)
  const currencyCode = resolveCurrencyCode(settingsMap['workshop.currencyCode'])
  const currencyFormat = resolveCurrencyFormat(settingsMap['workshop.currencyFormat'])
  const [t, common, tStatus, tExpenses] = await Promise.all([
    getTranslations({ locale, namespace: 'billing' }),
    getTranslations({ locale, namespace: 'common.salaries' }),
    getTranslations({ locale, namespace: 'service.basicInfo.statusOptions' }),
    getTranslations({ locale, namespace: 'expenses' }),
  ])

  const money = (value: number) =>
    formatCurrency(value, currencyCode, currencyFormat, { hideCurrency: true })
  const date = (value: Date | string) =>
    formatDateForPdf(
      value,
      settingsMap['workshop.dateFormat'],
      settingsMap['workshop.timezone']
    )
  const workStatusLabel = (value: string) => {
    const key = {
      pending: 'pending',
      'in-progress': 'in_progress',
      'waiting-parts': 'waiting_parts',
      completed: 'completed',
    }[value]
    return key ? tStatus(key) : value
  }
  const paymentStatusLabel = (value: string) =>
    ({
      paid: t('history.statusPaid'),
      partial: t('history.statusPartial'),
      unpaid: t('history.statusUnpaid'),
    })[value.toLowerCase()] ?? value
  const deliveryLabel = (record: { sentAt: string | Date | null; viewCount: number }) => {
    const state = deliveryState(record)
    if (state === 'viewed') return t('history.deliveryViewed')
    if (state === 'sent') return t('history.deliverySent')
    return '-'
  }

  const recipientNames = result.data.recipients ?? []
  const visibleRecipients = recipientNames.filter((name) =>
    selectedRecipientCols.includes(name)
  )
  const recipientLabels = visibleRecipients.map((name) => name || t('history.unassigned'))
  const uniqueCustomers = [
    ...new Set(
      result.data.records
        .map((record) => record.customer?.name?.trim())
        .filter(Boolean) as string[]
    ),
  ]
  const dateOnly = (value: string) =>
    formatDateForPdf(
      `${value}T12:00:00`,
      settingsMap['workshop.dateFormat'],
      settingsMap['workshop.timezone']
    )
  const filterParts: string[] = []
  if (uniqueCustomers.length === 1) {
    filterParts.push(`${t('history.columnCustomer')}: ${uniqueCustomers[0]}`)
  }
  if (search) filterParts.push(`${t('history.search')}: ${search}`)
  if (from || to) {
    const fromLabel = from ? dateOnly(from) : '...'
    const toLabel = to ? dateOnly(to) : '...'
    filterParts.push(`${tExpenses('from')} ${fromLabel} - ${tExpenses('to')} ${toLabel}`)
  }
  if (status === 'paid' || status === 'partial' || status === 'unpaid') {
    filterParts.push(paymentStatusLabel(status))
  }
  if (delivery === 'unviewed') filterParts.push(t('history.filterUnviewed'))
  if (completedOnly) filterParts.push(t('history.filterCompleted'))
  if (unassignedOnly) filterParts.push(t('history.unassigned'))
  if (jobKind) filterParts.push(`${t('history.kindFilter')}: ${t(`history.${KIND_LABEL_KEYS[jobKind]}`)}`)
  if (filterParts.length === 0) filterParts.push(t('history.statusAll'))
  const rows: BillingPdfRow[] = result.data.records.map((record) => {
    const balance = record.totalAmount - record.totalPaid
    const vehicle = record.vehicle
      ? [record.vehicle.year, record.vehicle.make, record.vehicle.model].filter(Boolean).join(' ')
      : ''
    return {
      id: record.id,
      invoiceNumber: record.invoiceNumber || '-',
      title: record.title || '-',
      vehicle: vehicle || '-',
      customer: record.customer?.name || '-',
      date: date(record.serviceDate),
      total: money(record.totalAmount),
      delivery: deliveryLabel(record),
      workStatus: workStatusLabel(record.workStatus),
      paid: money(record.totalPaid),
      paymentDate: record.lastPaymentDate ? date(record.lastPaymentDate) : '-',
      recipientPayments: visibleRecipients.map((recipient) => {
        const amount = record.recipientPayments?.[recipient] ?? 0
        return amount > 0 ? money(amount) : ''
      }),
      balance: `${money(balance)} · ${paymentStatusLabel(record.status)}`,
    }
  })

  const totalAmount = result.data.records.reduce((sum, record) => sum + record.totalAmount, 0)
  const totalPaid = result.data.records.reduce((sum, record) => sum + record.totalPaid, 0)
  const outstanding = totalAmount - totalPaid
  const shown = result.data.records.length
  const countLabel =
    result.data.total > shown ? `${shown} / ${result.data.total}` : String(shown)

  const element = React.createElement(BillingListPdf, {
    workshopName: settingsMap['workshop.name'] || 'Frembol',
    logoDataUri: logoFile?.dataUri,
    generatedLabel: date(new Date().toISOString()),
    filtersLabel: filterParts.join(' · '),
    recipients: recipientLabels,
    rows,
    totals: {
      count: countLabel,
      total: money(totalAmount),
      paid: money(totalPaid),
      outstanding: money(outstanding),
    },
    labels: {
      title: t('history.title'),
      generated: common('generated'),
      count: common('quantity'),
      total: t('history.totalRevenue'),
      paid: t('history.collected'),
      outstanding: t('history.outstanding'),
      invoice: t('history.columnInvoice'),
      jobTitle: t('history.columnTitle'),
      vehicle: t('history.columnVehicle'),
      customer: t('history.columnCustomer'),
      date: t('history.columnDate'),
      totalColumn: t('history.columnTotal'),
      delivery: t('history.columnDelivery'),
      workStatus: t('history.columnWorkStatus'),
      paidColumn: t('history.columnPaid'),
      paymentDate: t('history.paymentDate'),
      balance: t('history.columnBalance'),
      empty: t('history.noRecords'),
      footer: common('historyFooter'),
    },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = new Uint8Array(await renderToBuffer(element as any))
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="facturacion.pdf"',
      'Cache-Control': 'no-store, max-age=0, must-revalidate',
    },
  })
}
