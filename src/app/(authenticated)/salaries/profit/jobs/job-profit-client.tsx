'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import {
  ArrowLeft,
  ChevronDown,
  FileText,
  Package,
  ReceiptText,
  TrendingUp,
  Wrench,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DateInput } from '@/components/ui/date-input'
import { Label } from '@/components/ui/label'
import { useDateSettings } from '@/components/date-settings-context'
import { formatCurrency, formatDate } from '@/lib/format'
import {
  getJobProfitReport,
  type JobProfitRow,
} from '@/features/salaries/Actions/profitActions'

export function JobProfitClient({
  initial,
  initialStart,
  initialEnd,
  currencyCode,
  currencyFormat,
}: {
  initial: JobProfitRow[]
  initialStart: string
  initialEnd: string
  currencyCode: string
  currencyFormat: 'symbol' | 'code'
}) {
  const t = useTranslations('common.salaries')
  const { dateFormat } = useDateSettings()
  const [startDate, setStartDate] = useState(initialStart)
  const [endDate, setEndDate] = useState(initialEnd)
  const [rows, setRows] = useState(initial)
  const [loading, setLoading] = useState(false)
  const [openId, setOpenId] = useState<string | null>(initial[0]?.id ?? null)

  const money = (value: number) => formatCurrency(value, currencyCode, currencyFormat)
  const day = (value: string) => formatDate(new Date(`${value}T00:00:00`), dateFormat)

  const totals = useMemo(
    () =>
      rows.reduce(
        (sum, row) => ({
          work: sum.work + row.workAmount,
          pm: sum.pm + row.partsCost,
          paid: sum.paid + row.paid,
          credit: sum.credit + row.credit,
          utility: sum.utility + row.utility,
        }),
        { work: 0, pm: 0, paid: 0, credit: 0, utility: 0 }
      ),
    [rows]
  )

  const apply = async () => {
    if (startDate > endDate) return
    setLoading(true)
    const result = await getJobProfitReport({ startDate, endDate })
    setLoading(false)
    if (!result.success || !result.data) return
    setRows(result.data.rows)
    setOpenId(result.data.rows[0]?.id ?? null)
  }

  return (
    <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="icon" asChild className="shrink-0">
          <Link href="/reports?tab=profit" aria-label={t('dailyProfit')}>
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="bg-primary/10 text-primary ring-primary/15 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1">
          <FileText className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('jobsDetailTitle')}</h1>
          <p className="text-muted-foreground text-sm">{t('jobsDetailSubtitle')}</p>
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="jobs-profit-from">{t('fromDate')}</Label>
            <DateInput
              id="jobs-profit-from"
              name="jobsProfitFrom"
              value={startDate}
              onChange={setStartDate}
              className="h-10"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="jobs-profit-to">{t('toDate')}</Label>
            <DateInput
              id="jobs-profit-to"
              name="jobsProfitTo"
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

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Summary label={t('workAmount')} value={money(totals.work)} />
        <Summary label={t('pm')} value={money(totals.pm)} />
        <Summary label={t('paid')} value={money(totals.paid)} />
        <Summary label={t('credit')} value={money(totals.credit)} />
        <Summary
          label={t('utility')}
          value={money(totals.utility)}
          valueClassName={totals.utility >= 0 ? 'text-emerald-600' : 'text-rose-600'}
        />
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {t('noData')}
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((row) => {
            const open = openId === row.id
            return (
              <div key={row.id} className="overflow-hidden rounded-xl border bg-card shadow-sm">
                <button
                  type="button"
                  className="flex w-full flex-wrap items-start gap-3 p-4 text-left"
                  onClick={() => setOpenId(open ? null : row.id)}
                  aria-expanded={open}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary ring-1 ring-primary/15">
                    <Wrench className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{row.title}</p>
                      <Badge variant="outline">{row.orderNumber}</Badge>
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      {day(row.date)} · {row.customer || '—'} · {row.vehicle || '—'}
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-6">
                      <Value
                        label={t('pu')}
                        value={
                          row.labor.length === 1
                            ? money(row.labor[0].rate)
                            : row.labor.length > 1
                              ? t('severalLabor')
                              : '—'
                        }
                      />
                      <Value label={t('workAmount')} value={money(row.workAmount)} />
                      <Value label={t('pm')} value={money(row.partsCost)} />
                      <Value label={t('paid')} value={money(row.paid)} />
                      <Value label={t('credit')} value={money(row.credit)} />
                      <Value
                        label={t('utility')}
                        value={money(row.utility)}
                        className={row.utility >= 0 ? 'text-emerald-600' : 'text-rose-600'}
                      />
                    </div>
                    {row.receivedBy && (
                      <p className="text-muted-foreground mt-1 text-xs">
                        {t('receivedBy')}: {row.receivedBy}
                      </p>
                    )}
                  </div>
                  <ChevronDown
                    className={`text-muted-foreground h-4 w-4 transition-transform ${
                      open ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {open && (
                  <div className="space-y-3 border-t bg-muted/10 p-4">
                    <DetailSection icon={Wrench} title={t('laborDetail')} empty={row.labor.length === 0}>
                      {row.labor.map((labor) => (
                        <DetailRow
                          key={labor.id}
                          label={labor.description}
                          sub={`${t('pu')}: ${money(labor.rate)} × ${labor.quantity}`}
                          value={money(labor.total)}
                        />
                      ))}
                    </DetailSection>

                    <DetailSection icon={Package} title={t('materialsDetail')} empty={row.parts.length === 0}>
                      {row.parts.map((part) => (
                        <DetailRow
                          key={part.id}
                          label={part.name}
                          sub={`${t('pm')}: ${money(part.unitCost)} × ${part.quantity} · ${t('sale')}: ${money(part.unitPrice)}`}
                          value={money(part.total)}
                          badge={
                            <Badge variant="outline" className="text-[10px]">
                              {part.inventoryPartId ? t('inventoryOrigin') : t('externalOrigin')}
                            </Badge>
                          }
                        />
                      ))}
                    </DetailSection>

                    <DetailSection icon={ReceiptText} title={t('paymentsDetail')} empty={row.payments.length === 0}>
                      {row.payments.map((payment) => (
                        <DetailRow
                          key={payment.id}
                          label={`${day(payment.date)} · ${payment.method}`}
                          sub={
                            payment.receivedBy
                              ? `${t('receivedBy')}: ${payment.receivedBy}`
                              : t('receivedByNone')
                          }
                          value={money(payment.amount)}
                        />
                      ))}
                    </DetailSection>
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
  valueClassName = '',
}: {
  label: string
  value: string
  valueClassName?: string
}) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="text-muted-foreground text-[10px] uppercase tracking-wide">{label}</p>
      <p className={`mt-1 font-semibold tabular-nums ${valueClassName}`}>{value}</p>
    </div>
  )
}

function Value({
  label,
  value,
  className = '',
}: {
  label: string
  value: string
  className?: string
}) {
  return (
    <span>
      <span className="text-muted-foreground block text-[10px] uppercase tracking-wide">
        {label}
      </span>
      <span className={`font-medium tabular-nums ${className}`}>{value}</span>
    </span>
  )
}

function DetailSection({
  icon: Icon,
  title,
  empty,
  children,
}: {
  icon: typeof TrendingUp
  title: string
  empty: boolean
  children: React.ReactNode
}) {
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Icon className="h-4 w-4 text-primary" />
        {title}
      </h3>
      {empty ? (
        <p className="text-muted-foreground text-xs">—</p>
      ) : (
        <div className="space-y-1.5">{children}</div>
      )}
    </div>
  )
}

function DetailRow({
  label,
  sub,
  value,
  badge,
}: {
  label: string
  sub: string
  value: string
  badge?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium">{label}</span>
          {badge}
        </div>
        <p className="text-muted-foreground">{sub}</p>
      </div>
      <span className="font-semibold tabular-nums">{value}</span>
    </div>
  )
}
