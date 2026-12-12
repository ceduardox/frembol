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
import { addDaysIso, isValidIsoDate, todayIso } from '@/features/salaries/Lib/salaryPeriod'
import { buildPlanillaModel } from '@/features/salaries/Lib/planilla'
import { ProfitPlanillaPdf } from '@/features/salaries/Pdf/ProfitPlanillaPdf'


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

  const [settings, locale, recipientsSetting, jobsResult] = await Promise.all([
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
    db.paymentRecipient.findMany({
      where: { organizationId: ctx.organizationId, isActive: true },
      select: { name: true },
      orderBy: { name: 'asc' },
    }),
    getJobProfitReport({ startDate: from, endDate: to }),
  ])

  if (!jobsResult.success || !jobsResult.data) {
    return NextResponse.json({ error: 'Report unavailable' }, { status: 400 })
  }

  const settingsMap = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]))
  const currencyCode = resolveCurrencyCode(settingsMap['workshop.currencyCode'])
  const currencyFormat = resolveCurrencyFormat(settingsMap['workshop.currencyFormat'])
  const t = await getTranslations({ locale, namespace: 'common.salaries' })
  const money = (value: number) => formatCurrency(value, currencyCode, currencyFormat)
  const date = (value: string) =>
    formatDateForPdf(
      `${value.slice(0, 10)}T12:00:00`,
      settingsMap['workshop.dateFormat'],
      settingsMap['workshop.timezone']
    )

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
  })

  const element = React.createElement(ProfitPlanillaPdf, {
    workshopName: settingsMap['workshop.name'] || 'Frembol',
    rangeLabel: `${date(from)} - ${date(to)}`,
    generatedLabel: date(todayIso()),
    days: model.days,
    recipients: model.recipients,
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
    },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buffer = await renderToBuffer(element as any)
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="planilla-${from}-${to}.pdf"`,
      'Cache-Control': 'no-store, max-age=0, must-revalidate',
    },
  })
}



