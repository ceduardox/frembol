import React from 'react'
import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveWorkshopLocale } from '@/i18n/locale-from-request'
import { formatCurrency, formatDateForPdf } from '@/lib/format'
import { resolveCurrencyCode, resolveCurrencyFormat } from '@/lib/currencies'
import { getPartPurchasesReport } from '@/features/reports/Actions/reportActions'
import {
  PartPurchasesPdf,
  type PartPurchasesPdfRow,
} from '@/features/reports/Components/PartPurchasesPdf'
import { addDaysIso, isValidIsoDate, todayIso } from '@/features/salaries/Lib/salaryPeriod'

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

  const result = await getPartPurchasesReport({ startDate: from, endDate: to })
  if (!result.success || !result.data) {
    return NextResponse.json({ error: result.error || 'Report unavailable' }, { status: 400 })
  }

  const [settings, locale] = await Promise.all([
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
  const settingsMap = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]))
  const currencyCode = resolveCurrencyCode(settingsMap['workshop.currencyCode'])
  const currencyFormat = resolveCurrencyFormat(settingsMap['workshop.currencyFormat'])
  const t = await getTranslations({ locale, namespace: 'reports.purchases' })
  const common = await getTranslations({ locale, namespace: 'common.salaries' })

  const money = (value: number) => formatCurrency(value, currencyCode, currencyFormat)
  const date = (value: string) =>
    formatDateForPdf(
      `${value.slice(0, 10)}T12:00:00`,
      settingsMap['workshop.dateFormat'],
      settingsMap['workshop.timezone']
    )

  const rows: PartPurchasesPdfRow[] = result.data.rows.map((row) => ({
    date: date(row.date),
    orderNumber: row.orderNumber,
    customer: row.customer || '-',
    vehicle: row.vehicle ? `${row.vehicle}${row.plate ? ` · ${row.plate}` : ''}` : '-',
    partName: row.partName,
    partNumber: [row.partNumber, row.category].filter(Boolean).join(' · '),
    quantity: `${row.quantity}${row.unit ? ` ${row.unit}` : ''}`,
    unitCost: money(row.unitCost),
    totalCost: money(row.totalCost),
    receipt: row.receiptUrl ? t('yes') : t('noReceipt'),
    source: row.source === 'inventory' ? t('sources.inventory') : t('sources.external'),
  }))

  const element = React.createElement(PartPurchasesPdf, {
    workshopName: settingsMap['workshop.name'] || 'Frembol',
    workshopAddress: settingsMap['workshop.address'] || '',
    workshopPhone: settingsMap['workshop.phone'] || '',
    rangeLabel: `${date(from)} - ${date(to)}`,
    generatedLabel: date(todayIso()),
    rows,
    totals: {
      lines: String(result.data.totals.lines),
      withReceipt: String(result.data.totals.withReceipt),
      units: String(result.data.totals.units),
      cost: money(result.data.totals.cost),
    },
    labels: {
      title: t('title'),
      subtitle: t('description'),
      range: common('date'),
      generated: common('generated'),
      lines: t('summary.lines'),
      withReceipt: t('summary.withReceipt'),
      units: t('summary.units'),
      totalCost: t('summary.cost'),
      date: t('tableHeaders.date'),
      order: t('tableHeaders.order'),
      customer: t('tableHeaders.customer'),
      vehicle: t('tableHeaders.vehicle'),
      part: t('tableHeaders.part'),
      quantity: t('tableHeaders.quantity'),
      unitCost: t('tableHeaders.unitCost'),
      totalCostColumn: t('tableHeaders.totalCost'),
      receipt: t('tableHeaders.receipt'),
      source: t('tableHeaders.source'),
      empty: t('empty'),
      footer: common('historyFooter'),
    },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = await renderToBuffer(element as any)
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="compras-${from}-${to}.pdf"`,
      'Cache-Control': 'no-store, max-age=0, must-revalidate',
    },
  })
}
