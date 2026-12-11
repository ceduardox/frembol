import React from 'react'
import { NextResponse } from 'next/server'
import { renderToBuffer } from '@react-pdf/renderer'
import { getTranslations } from 'next-intl/server'
import { db } from '@/lib/db'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveWorkshopLocale } from '@/i18n/locale-from-request'
import { formatCurrency, formatDateForPdf } from '@/lib/format'
import { resolveCurrencyCode, resolveCurrencyFormat } from '@/lib/currencies'
import { getDailyProfitReport, getJobProfitReport } from '@/features/salaries/Actions/profitActions'
import { addDaysIso, isValidIsoDate, todayIso } from '@/features/salaries/Lib/salaryPeriod'
import {
  DailyProfitPdf,
  type DailyProfitPdfJob,
  type DailyProfitPdfOrder,
  type DailyProfitPdfMaterial,
  type DailyProfitPdfRow,
} from '@/features/salaries/Pdf/DailyProfitPdf'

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
  const t = await getTranslations({ locale, namespace: 'common.salaries' })
  const money = (value: number) =>
    formatCurrency(
      value,
      resolveCurrencyCode(settingsMap['workshop.currencyCode']),
      resolveCurrencyFormat(settingsMap['workshop.currencyFormat'])
    )
  const date = (value: string) =>
    formatDateForPdf(
      `${value}T12:00:00`,
      settingsMap['workshop.dateFormat'],
      settingsMap['workshop.timezone']
    )
  const rows: DailyProfitPdfRow[] = result.data.days.map((day) => ({
    date: date(day.date),
    jobs: day.jobs.length,
    revenue: money(day.revenue),
    materials: money(day.partsCost),
    materialsDetail: day.jobs
      .flatMap((job) =>
        job.parts.map(
          (part) =>
            `${part.name} ×${part.quantity} = ${money(part.unitCost * part.quantity)}`
        )
      )
      .join('; '),
    salaries: money(day.salaryCost),
    utility: money(day.utility),
  }))

  const detailedJobs: DailyProfitPdfJob[] = result.data.days.flatMap((day) =>
    day.jobs.map((job) => ({
      date: date(day.date),
      orderNumber: job.orderNumber,
      customer: job.customer,
      materials: job.materials,
      revenue: money(job.revenue),
      materialsCost: money(job.partsCost),
    }))
  )

  const materials: DailyProfitPdfMaterial[] = result.data.days.flatMap((day) =>
    day.jobs.flatMap((job) =>
      job.parts.map((part) => ({
        date: date(day.date),
        orderNumber: job.orderNumber,
        customer: job.customer,
        name: part.name,
        quantity: part.quantity,
        unitCost: money(part.unitCost),
        totalCost: money(part.unitCost * part.quantity),
      }))
    )
  )

  const jobsResult = await getJobProfitReport({ startDate: from, endDate: to })
  const orders: DailyProfitPdfOrder[] =
    jobsResult.success && jobsResult.data
      ? jobsResult.data.rows.map((job) => ({
          date: date(job.date),
          orderNumber: job.orderNumber,
          customer: job.customer,
          vehicle: job.vehicle,
          detail: job.title,
          materials: job.parts
            .map(
              (part) =>
                `${part.name} ×${part.quantity} (${money(part.unitCost)} c/u = ${money(part.unitCost * part.quantity)})`
            )
            .join('; '),
          pu: job.labor.length ? job.labor.map((line) => money(line.rate)).join(' / ') : '—',
          materialsCost: money(job.partsCost),
          workAmount: money(job.workAmount),
          paid: money(job.paid),
          credit: money(job.credit),
          utility: money(job.utility),
          receivedBy: job.receivedBy || '—',
        }))
      : []

  const element = React.createElement(DailyProfitPdf, {
    workshopName: settingsMap['workshop.name'] || 'Frembol',
    workshopAddress: settingsMap['workshop.address'] || '',
    workshopPhone: settingsMap['workshop.phone'] || '',
    rangeLabel: `${date(from)} - ${date(to)}`,
    generatedLabel: date(todayIso()),
    rows,
    detailedJobs,
    materials,
    orders,
    totals: {
      revenue: money(result.data.totals.revenue),
      materials: money(result.data.totals.partsCost),
      salaries: money(result.data.totals.salaryCost),
      utility: money(result.data.totals.utility),
    },
    labels: {
      title: t('dailyProfit'),
      subtitle: t('dailyProfitSubtitle'),
      date: t('date'),
      jobs: t('jobs'),
      revenue: t('cobro'),
      materials: t('materials'),
      salaries: t('salaries'),
      utility: t('utility'),
      totals: t('totals'),
      generated: t('generated'),
      footer: t('historyFooter'),
      customer: t('customer'),
      materialsDetail: t('materialsDetail'),
      materialsCost: t('pm'),
      orderNumber: t('orderNumber'),
      quantity: t('quantity'),
      unitCost: t('unitCost'),
      totalCost: t('totalCost'),
      vehicle: t('vehicle'),
      detail: t('detail'),
      pu: t('pu'),
      workAmount: t('workAmount'),
      paid: t('paid'),
      credit: t('credit'),
      receivedBy: t('receivedBy'),
      ordersTitle: t('ordersTitle'),
    },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = await renderToBuffer(element as any)
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="rentabilidad-${from}-${to}.pdf"`,
      'Cache-Control': 'no-store, max-age=0, must-revalidate',
    },
  })
}



