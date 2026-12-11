'use client'

import { Fragment, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ArrowLeft, BriefcaseBusiness, ChevronDown, Download, FileSpreadsheet, FileText, TrendingUp, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DateInput } from '@/components/ui/date-input'
import { Label } from '@/components/ui/label'
import { useDateSettings } from '@/components/date-settings-context'
import { formatCurrency, formatDate } from '@/lib/format'
import {
  getDailyProfitReport,
  type DailyProfitRow,
} from '@/features/salaries/Actions/profitActions'

type Totals = {
  revenue: number
  partsCost: number
  salaryCost: number
  utility: number
}

export function DailyProfitClient({
  initial,
  initialTotals,
  initialStart,
  initialEnd,
  currencyCode,
  currencyFormat,
  embedded = false,
}: {
  initial: DailyProfitRow[]
  initialTotals: Totals
  initialStart: string
  initialEnd: string
  currencyCode: string
  currencyFormat: 'symbol' | 'code'
  embedded?: boolean
}) {
  const t = useTranslations('common.salaries')
  const { dateFormat } = useDateSettings()
  const [startDate, setStartDate] = useState(initialStart)
  const [endDate, setEndDate] = useState(initialEnd)
  const [days, setDays] = useState(initial)
  const [totals, setTotals] = useState(initialTotals)
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(initial[0]?.date ?? null)

  const money = (value: number) => formatCurrency(value, currencyCode, currencyFormat)
  const dayLabel = (value: string) => formatDate(new Date(`${value}T00:00:00`), dateFormat)
  const exportQuery = `?from=${encodeURIComponent(startDate)}&to=${encodeURIComponent(endDate)}`

  const apply = async () => {
    if (startDate > endDate) return
    setLoading(true)
    const result = await getDailyProfitReport({ startDate, endDate })
    setLoading(false)
    if (!result.success || !result.data) return
    setDays(result.data.days)
    setTotals(result.data.totals)
    setExpanded(result.data.days[0]?.date ?? null)
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {!embedded && (
            <Button variant="ghost" size="icon" asChild className="shrink-0">
              <Link href="/salaries" aria-label={t('title')}>
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
          )}
          <div className="bg-primary/10 text-primary ring-primary/15 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('dailyProfit')}</h1>
            <p className="text-muted-foreground text-sm">{t('dailyProfitSubtitle')}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href="/reports/profit/jobs">
            <FileText className="mr-1 h-4 w-4" />
            {t('jobsDetailTitle')}
          </Link>
        </Button>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="profit-from">{t('fromDate')}</Label>
            <DateInput
              id="profit-from"
              name="profitFrom"
              value={startDate}
              onChange={setStartDate}
              className="h-10"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profit-to">{t('toDate')}</Label>
            <DateInput
              id="profit-to"
              name="profitTo"
              value={endDate}
              onChange={setEndDate}
              className="h-10"
            />
          </div>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button onClick={() => void apply()} disabled={loading || startDate > endDate}>
              {loading ? t('loading') : t('apply')}
            </Button>
            <Button variant="outline" asChild>
              <a href={`/api/protected/reports/profit-pdf${exportQuery}`} target="_blank" rel="noreferrer">
                <Download className="mr-1 h-4 w-4" />
                PDF
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`/api/protected/reports/profit-excel${exportQuery}`}>
                <FileSpreadsheet className="mr-1 h-4 w-4" />
                Excel
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Summary label={t('cobro')} value={money(totals.revenue)} tone="primary" />
        <Summary label={t('materials')} value={money(totals.partsCost)} tone="rose" />
        <Summary label={t('salaries')} value={money(totals.salaryCost)} tone="amber" />
        <Summary label={t('utility')} value={money(totals.utility)} tone="emerald" />
      </div>

      {days.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {t('noData')}
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border bg-card shadow-sm md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr className="border-b">
                  <th className="px-4 py-2.5 text-left font-medium">{t('date')}</th>
                  <th className="px-4 py-2.5 text-center font-medium">{t('jobs')}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t('cobro')}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t('materials')}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t('salaries')}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t('utility')}</th>
                </tr>
              </thead>
              <tbody>
                {days.map((day) => {
                  const isOpen = expanded === day.date
                  return (
                    <Fragment key={day.date}>
                      <tr
                        className="hover:bg-muted/30 cursor-pointer border-b"
                        onClick={() => setExpanded(isOpen ? null : day.date)}
                      >
                        <td className="px-4 py-2.5 font-medium">
                          <span className="flex items-center gap-1.5">
                            <ChevronDown
                              className={`text-muted-foreground h-3.5 w-3.5 transition-transform ${
                                isOpen ? 'rotate-180' : ''
                              }`}
                            />
                            {dayLabel(day.date)}
                          </span>
                        </td>
                        <td className="text-muted-foreground px-4 py-2.5 text-center">
                          {day.jobs.length}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {money(day.revenue)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {money(day.partsCost)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {money(day.salaryCost)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                            day.utility >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {money(day.utility)}
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b">
                          <td colSpan={6} className="p-0">
                            <div className="bg-muted/10">
                              <DayDetails day={day} t={t} money={money} />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 bg-muted/20 font-semibold">
                  <td className="px-4 py-2.5" colSpan={2}>
                    {t('totals')}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {money(totals.revenue)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {money(totals.partsCost)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {money(totals.salaryCost)}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {money(totals.utility)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="space-y-2 md:hidden">
          {days.map((day) => {
            const isOpen = expanded === day.date
            return (
              <div key={day.date} className="overflow-hidden rounded-xl border bg-card shadow-sm">
                <button
                  type="button"
                  className="flex w-full flex-wrap items-center gap-3 p-4 text-left"
                  onClick={() => setExpanded(isOpen ? null : day.date)}
                  aria-expanded={isOpen}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/15">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{dayLabel(day.date)}</p>
                    <p className="text-muted-foreground text-xs">
                      {day.jobs.length} {t('jobs')} · {day.workers.length} {t('workers')}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-right text-xs sm:grid-cols-4">
                    <span>
                      <span className="text-muted-foreground block text-[10px] uppercase">
                        {t('cobro')}
                      </span>
                      <span className="font-medium tabular-nums">{money(day.revenue)}</span>
                    </span>
                    <span>
                      <span className="text-muted-foreground block text-[10px] uppercase">
                        {t('materials')}
                      </span>
                      <span className="font-medium tabular-nums">{money(day.partsCost)}</span>
                    </span>
                    <span>
                      <span className="text-muted-foreground block text-[10px] uppercase">
                        {t('salaries')}
                      </span>
                      <span className="font-medium tabular-nums">{money(day.salaryCost)}</span>
                    </span>
                    <span>
                      <span className="text-muted-foreground block text-[10px] uppercase">
                        {t('utility')}
                      </span>
                      <span
                        className={`font-semibold tabular-nums ${
                          day.utility >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {money(day.utility)}
                      </span>
                    </span>
                  </div>
                  <ChevronDown
                    className={`text-muted-foreground h-4 w-4 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="grid gap-3 border-t bg-muted/10 p-4 lg:grid-cols-2">
                    <div>
                      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                        <BriefcaseBusiness className="h-4 w-4 text-primary" />
                        {t('jobs')}
                      </h3>
                      <div className="space-y-1.5">
                        {day.jobs.map((job) => (
                          <div
                            key={job.id}
                            className="rounded-lg border bg-card px-3 py-2 text-xs"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-medium">{job.title}</p>
                                <p className="text-muted-foreground truncate">
                                  {job.customer || '—'} · {job.vehicle || '—'}
                                </p>
                              </div>
                              <Badge variant="outline" className="shrink-0">
                                {job.orderNumber}
                              </Badge>
                            </div>
                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
                              <span>
                                {t('cobro')}: {money(job.revenue)}
                              </span>
                              <span>
                                {t('materials')}: {money(job.partsCost)}
                              </span>
                              {job.materials && (
                                <span className="w-full">{t('materials')}: {job.materials}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                        <Users className="h-4 w-4 text-primary" />
                        {t('salaries')}
                      </h3>
                      <div className="space-y-1.5">
                        {day.workers.map((worker) => (
                          <div
                            key={worker.id}
                            className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-xs"
                          >
                            <span>{worker.name}</span>
                            <span className="font-medium tabular-nums">
                              {money(worker.dailyCost)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        </>
      )}
    </div>
  )
}

function DayDetails({
  day,
  t,
  money,
}: {
  day: DailyProfitRow
  t: (key: string) => string
  money: (value: number) => string
}) {
  return (
    <div className="space-y-4 p-4">
      <div>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <BriefcaseBusiness className="h-4 w-4 text-primary" />
          {t('jobs')}
        </h3>

        {day.jobs.length === 0 ? (
          <p className="text-muted-foreground text-xs">—</p>
        ) : (
          <>
            <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-2.5 py-2 text-left font-medium">{t('orderNumber')}</th>
                    <th className="px-2.5 py-2 text-left font-medium">{t('customer')}</th>
                    <th className="px-2.5 py-2 text-left font-medium">{t('vehicle')}</th>
                    <th className="px-2.5 py-2 text-left font-medium">{t('detail')}</th>
                    <th className="px-2.5 py-2 text-left font-medium">{t('materialsDetail')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">{t('cobro')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">{t('pm')}</th>
                    <th className="px-2.5 py-2 text-right font-medium">{t('utility')}</th>
                  </tr>
                </thead>
                <tbody>
                  {day.jobs.map((job) => {
                    const utility = job.revenue - job.partsCost
                    return (
                      <tr key={job.id} className="border-t">
                        <td className="px-2.5 py-2 font-medium">{job.orderNumber}</td>
                        <td className="px-2.5 py-2">{job.customer || '—'}</td>
                        <td className="text-muted-foreground px-2.5 py-2">
                          {job.vehicle || '—'}
                        </td>
                        <td className="px-2.5 py-2">{job.title}</td>
                        <td className="text-muted-foreground px-2.5 py-2">
                          {job.materials || '—'}
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums">
                          {money(job.revenue)}
                        </td>
                        <td className="px-2.5 py-2 text-right tabular-nums">
                          {money(job.partsCost)}
                        </td>
                        <td
                          className={`px-2.5 py-2 text-right font-semibold tabular-nums ${
                            utility >= 0 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {money(utility)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="space-y-2 md:hidden">
              {day.jobs.map((job) => {
                const utility = job.revenue - job.partsCost
                return (
                  <div key={job.id} className="rounded-lg border bg-card p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold">{job.title}</p>
                      <Badge variant="outline">{job.orderNumber}</Badge>
                    </div>
                    <p className="text-muted-foreground mt-1">
                      {job.customer || '—'} · {job.vehicle || '—'}
                    </p>
                    <p className="text-muted-foreground mt-1">
                      {t('materialsDetail')}: {job.materials || '—'}
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-2 border-t pt-2">
                      <Metric inline label={t('cobro')} value={money(job.revenue)} />
                      <Metric inline label={t('pm')} value={money(job.partsCost)} />
                      <Metric
                        inline
                        label={t('utility')}
                        value={money(utility)}
                        className={utility >= 0 ? 'text-emerald-600' : 'text-rose-600'}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      <div>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Users className="h-4 w-4 text-primary" />
          {t('salaries')}
        </h3>
        {day.workers.length === 0 ? (
          <p className="text-muted-foreground text-xs">—</p>
        ) : (
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {day.workers.map((worker) => (
              <div
                key={worker.id}
                className="flex items-center justify-between rounded-lg border bg-card px-3 py-2 text-xs"
              >
                <span className="truncate">{worker.name}</span>
                <span className="font-medium tabular-nums">{money(worker.dailyCost)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function Metric({
  label,
  value,
  className = '',
  inline = false,
}: {
  label: string
  value: string
  className?: string
  inline?: boolean
}) {
  return (
    <div className={inline ? '' : 'rounded-lg border p-2'}>
      <p className="text-muted-foreground text-[10px] uppercase tracking-wide">{label}</p>
      <p className={`font-semibold tabular-nums ${className}`}>{value}</p>
    </div>
  )
}

function Summary({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone: 'primary' | 'rose' | 'amber' | 'emerald'
}) {
  const tones = {
    primary: 'border-primary/15 bg-primary/5',
    rose: 'border-rose-500/15 bg-rose-500/5',
    amber: 'border-amber-500/15 bg-amber-500/5',
    emerald: 'border-emerald-500/15 bg-emerald-500/5',
  }[tone]
  return (
    <div className={`rounded-xl border p-3 ${tones}`}>
      <p className="text-muted-foreground text-[10px] uppercase tracking-wide">{label}</p>
      <p className="mt-1 text-base font-semibold tabular-nums">{value}</p>
    </div>
  )
}

