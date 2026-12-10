'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ArrowLeft, BriefcaseBusiness, ChevronDown, FileText, TrendingUp, Users } from 'lucide-react'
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
          <Button onClick={() => void apply()} disabled={loading || startDate > endDate}>
            {loading ? t('loading') : t('apply')}
          </Button>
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
        <div className="space-y-2">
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
      )}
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
