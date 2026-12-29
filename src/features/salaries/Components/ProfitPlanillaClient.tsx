'use client'

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import {
  Columns3,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Search,
  Table2,
  TrendingUp,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DataTablePagination } from '@/components/data-table-pagination'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { DateInput } from '@/components/ui/date-input'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useDateSettings } from '@/components/date-settings-context'
import { formatCurrency, formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  getJobProfitReport,
  getProfitCashFlowReport,
  type JobProfitRow,
  type ProfitCashFlowReport,
} from '@/features/salaries/Actions/profitActions'
import {
  buildCashFlowModel,
  buildJobReferentialModel,
  type CashFlowDay,
  type CashFlowRow,
} from '@/features/salaries/Lib/planilla'
import { expenseCategories } from '@/features/expenses/Schema/expenseSchema'
import { addDaysIso, todayIso } from '@/features/salaries/Lib/salaryPeriod'

type CashTypeFilter = 'all' | 'payment' | 'operating' | 'inventory'

type CashColumnKey =
  | 'date'
  | 'typeLabel'
  | 'orderNumber'
  | 'customer'
  | 'detail'
  | 'person'
  | 'method'
  | 'income'
  | 'expense'
  | 'net'

type CashColumn = {
  key: CashColumnKey
  label: string
  weight: number
  align?: 'left' | 'right' | 'center'
}

function matchesQuery(job: JobProfitRow, query: string) {
  if (!query) return true
  return [
    job.customer,
    job.vehicle,
    job.title,
    job.orderNumber,
    ...job.labor.map((line) => line.description),
    ...job.parts.map((part) => `${part.name} ${part.partNumber ?? ''}`),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(query)
}

function matchesEvent(event: ProfitCashFlowReport['events'][number], query: string) {
  if (!query) return true
  return [
    event.orderNumber,
    event.customer,
    event.detail,
    event.person,
    event.category,
    event.supplier,
    event.documentNumber,
    event.paymentMethod,
    ...event.items.map((item) => item.name),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .includes(query)
}

export function ProfitPlanillaClient({
  currencyCode,
  currencyFormat,
  embedded = false,
  initialStart,
  initialEnd,
}: {
  currencyCode: string
  currencyFormat: 'symbol' | 'code'
  embedded?: boolean
  initialStart?: string
  initialEnd?: string
}) {
  const t = useTranslations('common.salaries')
  const te = useTranslations('expenses')
  const locale = useLocale()
  const { dateFormat, weekStartDay } = useDateSettings()
  const today = todayIso()
  const defaultStart = initialStart ?? addDaysIso(today, -30)
  const defaultEnd = initialEnd ?? today

  const [startDate, setStartDate] = useState(defaultStart)
  const [endDate, setEndDate] = useState(defaultEnd)
  const [cashData, setCashData] = useState<ProfitCashFlowReport | null>(null)
  const [jobs, setJobs] = useState<JobProfitRow[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<CashTypeFilter>('all')
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(() => new Set())
  const [showJobUtility, setShowJobUtility] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)
  const [sheetSize, setSheetSize] = useState<'letter' | 'legal'>('legal')
  const [textSize, setTextSize] = useState<'xs' | 'small' | 'normal' | 'large' | 'xl'>(
    'normal'
  )

  useEffect(() => {
    setPage(1)
  }, [query, typeFilter, startDate, endDate, pageSize])

  const money = useCallback(
    (value: number) =>
      formatCurrency(value, currencyCode, currencyFormat, {
        trimZeroDecimals: true,
        hideCurrency: true,
      }),
    [currencyCode, currencyFormat]
  )

  const dateLabel = useCallback(
    (isoDate: string) => formatDate(new Date(`${isoDate}T00:00:00`), dateFormat),
    [dateFormat]
  )

  const dayLabel = useCallback(
    (isoDate: string) =>
      new Intl.DateTimeFormat(locale, { weekday: 'long' })
        .format(new Date(`${isoDate}T12:00:00`))
        .toUpperCase(),
    [locale]
  )

  const expenseCategoryLabel = useCallback(
    (value: string) =>
      (expenseCategories as readonly string[]).includes(value)
        ? te(`categories.${value}`)
        : value,
    [te]
  )

  const expenseMethodLabel = useCallback(
    (value: string | null) => {
      if (!value) return '-'
      return (['cash', 'transfer', 'card', 'qr', 'other'] as readonly string[]).includes(value)
        ? te(`paymentMethods.${value}`)
        : value
    },
    [te]
  )

  const load = useCallback(async (from: string, to: string) => {
    setLoading(true)
    const [cashResult, jobsResult] = await Promise.all([
      getProfitCashFlowReport({ startDate: from, endDate: to }),
      getJobProfitReport({ startDate: from, endDate: to }),
    ])
    if (cashResult.success && cashResult.data) setCashData(cashResult.data)
    else setCashData(null)
    if (jobsResult.success && jobsResult.data) setJobs(jobsResult.data.rows)
    else setJobs([])
    setLoading(false)
  }, [])

  useEffect(() => {
    void load(defaultStart, defaultEnd)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const apply = () => {
    if (startDate > endDate) return
    void load(startDate, endDate)
  }

  const applyRange = (from: string, to: string) => {
    if (from > to) return
    setStartDate(from)
    setEndDate(to)
    void load(from, to)
  }

  const weekStartOffset = (() => {
    const day = new Date(`${today}T12:00:00`).getDay()
    return (day - weekStartDay + 7) % 7
  })()
  const quickRanges = [
    { key: 'filterToday', from: today, to: today },
    { key: 'filterYesterday', from: addDaysIso(today, -1), to: addDaysIso(today, -1) },
    { key: 'filterWeek', from: addDaysIso(today, -weekStartOffset), to: today },
    { key: 'filterMonth', from: `${today.slice(0, 7)}-01`, to: today },
  ]

  const search = query.trim().toLowerCase()
  const filteredEvents = useMemo(
    () =>
      (cashData?.events ?? []).filter((event) => {
        if (typeFilter !== 'all' && event.type !== typeFilter) return false
        return matchesEvent(event, search)
      }),
    [cashData, typeFilter, search]
  )

  const filteredJobs = useMemo(
    () => jobs.filter((job) => matchesQuery(job, search)),
    [jobs, search]
  )

  const model = useMemo(
    () =>
      buildCashFlowModel(filteredEvents, {
        unassignedLabel: t('unassigned'),
        paymentLabel: t('cobro'),
        operatingLabel: t('operatingExpenses'),
        inventoryLabel: t('inventoryPurchases'),
        categoryLabel: expenseCategoryLabel,
        methodLabel: expenseMethodLabel,
        money,
        date: dateLabel,
        dayLabel,
      }),
    [
      filteredEvents,
      t,
      expenseCategoryLabel,
      expenseMethodLabel,
      money,
      dateLabel,
      dayLabel,
    ]
  )

  const jobModel = useMemo(
    () =>
      buildJobReferentialModel(filteredJobs, {
        money,
        date: dateLabel,
        statusLabel: (tone) =>
          t(tone === 'paid' ? 'paidStatus' : tone === 'partial' ? 'partial' : 'pending'),
        manualPaidMemo: t('manualPaidMemo'),
      }),
    [filteredJobs, money, dateLabel, t]
  )

  const receivableTotal = cashData?.receivables.total ?? 0
  const receivableCount = cashData?.receivables.count ?? 0
  const payableTotal = cashData?.payables.total ?? 0
  const payableOverdue = cashData?.payables.overdue ?? 0
  const payableCount = cashData?.payables.count ?? 0

  const cashColumns: CashColumn[] = [
    { key: 'date', label: t('date'), weight: 6, align: 'center' },
    { key: 'typeLabel', label: t('type'), weight: 8, align: 'center' },
    { key: 'orderNumber', label: t('orderNumber'), weight: 8, align: 'center' },
    { key: 'customer', label: t('customer'), weight: 10 },
    { key: 'detail', label: t('detail'), weight: 24 },
    { key: 'person', label: t('person'), weight: 9 },
    { key: 'method', label: te('paymentMethod'), weight: 7, align: 'center' },
    { key: 'income', label: t('cobro'), weight: 8, align: 'right' },
    { key: 'expense', label: t('expenseAmountColumn'), weight: 8, align: 'right' },
    { key: 'net', label: t('netUtility'), weight: 8, align: 'right' },
  ]
  const visibleColumns = cashColumns.filter((column) => !hiddenColumns.has(column.key))
  const totalWeight = visibleColumns.reduce((sum, column) => sum + column.weight, 0)
  const totalRows = useMemo(
    () => model.days.reduce((sum, day) => sum + day.rows.length, 0),
    [model.days]
  )
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pagedDays = useMemo(() => {
    const flat = model.days.flatMap((day) =>
      day.rows.map((row) => ({
        dateKey: day.dateKey,
        dayLabel: day.dayLabel,
        dateLabel: day.dateLabel,
        row,
      }))
    )
    const start = (currentPage - 1) * pageSize
    const slice = flat.slice(start, start + pageSize)
    const grouped: CashFlowDay[] = []
    for (const item of slice) {
      const last = grouped[grouped.length - 1]
      if (last && last.dateKey === item.dateKey) {
        last.rows.push(item.row)
      } else {
        grouped.push({
          dateKey: item.dateKey,
          dayLabel: item.dayLabel,
          dateLabel: item.dateLabel,
          rows: [item.row],
        })
      }
    }
    return grouped
  }, [model.days, currentPage, pageSize])

  const exportQuery = `?from=${encodeURIComponent(startDate)}&to=${encodeURIComponent(endDate)}`
  const hiddenParam = [...hiddenColumns].sort().join(',')
  const pdfParams = new URLSearchParams({
    from: startDate,
    to: endDate,
    pageSize: sheetSize,
    textSize,
  })
  if (hiddenParam) pdfParams.set('hidden', hiddenParam)
  const pdfQuery = `?${pdfParams.toString()}`

  const toggleColumn = (key: string, visible: boolean) => {
    setHiddenColumns((current) => {
      const next = new Set(current)
      if (visible) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const hideColumn = (key: string) => hiddenColumns.has(key)

  return (
    <div className={cn('space-y-4', !embedded && 'p-4 pt-0')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 text-primary ring-primary/15 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('cashFlow')}</h1>
            <p className="text-muted-foreground text-sm">{t('cashFlowSubtitle')}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowJobUtility(true)}>
            <Table2 className="mr-1 h-4 w-4" />
            {t('jobUtilityTitle')}
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={`/api/protected/reports/profit-pdf${pdfQuery}`} target="_blank" rel="noreferrer">
              <Download className="mr-1 h-4 w-4" />
              PDF
            </a>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <a href={`/api/protected/reports/profit-excel${exportQuery}`}>
              <FileSpreadsheet className="mr-1 h-4 w-4" />
              Excel
            </a>
          </Button>
        </div>
      </div>

      <div className="bg-card rounded-xl border p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {quickRanges.map((range) => {
            const active = startDate === range.from && endDate === range.to
            return (
              <Button
                key={range.key}
                type="button"
                variant={active ? 'default' : 'outline'}
                size="sm"
                className="h-8 text-xs"
                onClick={() => applyRange(range.from, range.to)}
                disabled={loading}
              >
                {t(range.key)}
              </Button>
            )
          })}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="planilla-from">{t('fromDate')}</Label>
            <DateInput
              id="planilla-from"
              name="planillaFrom"
              value={startDate}
              onChange={setStartDate}
              className="h-9 w-[150px]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="planilla-to">{t('toDate')}</Label>
            <DateInput
              id="planilla-to"
              name="planillaTo"
              value={endDate}
              onChange={setEndDate}
              className="h-9 w-[150px]"
            />
          </div>
          <Button
            size="sm"
            className="h-9"
            onClick={apply}
            disabled={loading || startDate > endDate}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : t('apply')}
          </Button>
          <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
            <Search className="text-muted-foreground pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('searchPlaceholder')}
              className="h-9 pl-8 text-sm"
            />
          </div>
          <Select
            value={typeFilter}
            onValueChange={(value) => setTypeFilter(value as CashTypeFilter)}
          >
            <SelectTrigger className="h-9 w-[165px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allEntries')}</SelectItem>
              <SelectItem value="payment">{t('cobro')}</SelectItem>
              <SelectItem value="operating">{t('operatingExpenses')}</SelectItem>
              <SelectItem value="inventory">{t('inventoryPurchases')}</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground text-xs font-medium">{t('sheetSize')}</span>
            <Select
              value={sheetSize}
              onValueChange={(value) => setSheetSize(value as 'letter' | 'legal')}
            >
              <SelectTrigger className="h-9 w-[105px]" aria-label={t('sheetSize')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="letter">{t('sheetLetter')}</SelectItem>
                <SelectItem value="legal">{t('sheetLegal')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground text-xs font-medium">{t('textSize')}</span>
            <Select
              value={textSize}
              onValueChange={(value) =>
                setTextSize(value as 'xs' | 'small' | 'normal' | 'large' | 'xl')
              }
            >
              <SelectTrigger className="h-9 w-[130px]" aria-label={t('textSize')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="xs">{t('textXSmall')}</SelectItem>
                <SelectItem value="small">{t('textSmall')}</SelectItem>
                <SelectItem value="normal">{t('textNormal')}</SelectItem>
                <SelectItem value="large">{t('textLarge')}</SelectItem>
                <SelectItem value="xl">{t('textXLarge')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5">
                <Columns3 className="h-4 w-4" />
                {t('columns')}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{t('showColumns')}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => setHiddenColumns(new Set())}
                >
                  {t('allColumns')}
                </Button>
              </div>
              <div className="max-h-72 space-y-1 overflow-y-auto">
                {cashColumns.map((column) => (
                  <label
                    key={column.key}
                    className="hover:bg-muted/60 flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-xs"
                  >
                    <Checkbox
                      checked={!hiddenColumns.has(column.key)}
                      onCheckedChange={(checked) => toggleColumn(column.key, checked === true)}
                    />
                    <span className="truncate">{column.label}</span>
                  </label>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          <Button
            variant="outline"
            size="sm"
            className="h-9 w-9 p-0"
            onClick={apply}
            disabled={loading}
            aria-label={t('loading')}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </Button>
        </div>
        <p className="text-muted-foreground mt-3 text-xs">{t('cashBasisNote')}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <SummaryMetric
          label={t('netUtility')}
          value={model.totals.net}
          tone={model.totals.net.trim().startsWith('-') ? 'rose' : 'emerald'}
        />
        <SummaryMetric
          label={t('cobro')}
          value={model.totals.received}
          tone="emerald"
        />
        <SummaryMetric
          label={t('operatingExpenses')}
          value={model.totals.operating}
          tone="rose"
        />
        <SummaryMetric
          label={t('inventoryPurchasesPaid')}
          value={model.totals.inventory}
          tone="rose"
        />
        <SummaryMetric
          label={t('receivable')}
          value={money(receivableTotal)}
          tone="amber"
          hint={receivableCount > 0 ? `${receivableCount} ${t('jobs')}` : undefined}
        />
        <SummaryMetric
          label={t('payable')}
          value={money(payableTotal)}
          tone={payableOverdue > 0.005 ? 'rose' : 'amber'}
          hint={
            payableCount > 0
              ? `${payableCount} ${t('openPurchases')}${
                  payableOverdue > 0.005 ? ` · ${t('overdue')}: ${money(payableOverdue)}` : ''
                }`
              : undefined
          }
        />
      </div>

      <div className="bg-card overflow-hidden rounded-xl border shadow-sm">
        {loading && !cashData ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="text-muted-foreground h-5 w-5 animate-spin" />
          </div>
        ) : totalRows === 0 ? (
          <div className="text-muted-foreground p-10 text-center text-sm">
            {t('noCashMovement')}
          </div>
        ) : (
          <>
            <div
              className="hidden overflow-x-auto md:block [&_td]:text-[length:var(--planilla-table-font)] [&_th]:text-[length:var(--planilla-head-font)]"
              style={
                {
                  '--planilla-head-font': '11px',
                  '--planilla-table-font': '12px',
                } as CSSProperties
              }
            >
              <table className="w-full table-fixed border-collapse">
                <colgroup>
                  {visibleColumns.map((column) => (
                    <col
                      key={column.key}
                      style={{
                        width: `${totalWeight > 0 ? (column.weight / totalWeight) * 100 : 0}%`,
                      }}
                    />
                  ))}
                </colgroup>
                <thead>
                  <tr className="bg-muted/50">
                    {visibleColumns.map((column) => (
                      <th
                        key={column.key}
                        className="border-border/80 border px-1.5 py-1.5 text-center text-[11px] leading-tight font-semibold"
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pagedDays.map((day) => (
                    <CashFlowDayRows
                      key={`${day.dateKey}-${currentPage}`}
                      day={day}
                      columns={visibleColumns}
                    />
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/70 border-t-2">
                    {visibleColumns.map((column, index) => (
                      <td
                        key={column.key}
                        className={cn(
                          'border-border/80 border px-2 py-2 font-semibold',
                          column.align === 'right' && 'text-right tabular-nums',
                          column.key === 'income' && 'text-emerald-700 dark:text-emerald-300',
                          column.key === 'expense' && 'text-rose-700 dark:text-rose-300',
                          column.key === 'net' &&
                            (model.totals.net.trim().startsWith('-')
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-emerald-700 dark:text-emerald-300')
                        )}
                      >
                        {column.key === 'income'
                          ? model.totals.received
                          : column.key === 'expense'
                            ? model.totals.expenses
                            : column.key === 'net'
                              ? model.totals.net
                              : index === 0
                                ? t('totals')
                                : ''}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="divide-y md:hidden">
              {pagedDays.map((day) => (
                <div key={`${day.dateKey}-${currentPage}`}>
                  <div className="border-l-2 border-sky-500/70 bg-muted/40 px-3 py-2 text-[11px] font-semibold tracking-wide uppercase">
                    {day.dayLabel} — {day.dateLabel}
                  </div>
                  {day.rows.map((row) => (
                    <div key={row.id} className="space-y-2 border-b p-3 last:border-b-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px]">
                              {row.typeLabel}
                            </Badge>
                            {row.orderNumber && (
                              <span className="font-mono text-[11px]">{row.orderNumber}</span>
                            )}
                          </div>
                          <p className="mt-1 truncate text-sm font-semibold">
                            {row.customer || row.detail}
                          </p>
                          {row.customer && (
                            <p className="text-muted-foreground whitespace-pre-line text-[11px]">
                              {row.detail}
                            </p>
                          )}
                        </div>
                        <span
                          className={cn(
                            'shrink-0 text-sm font-semibold tabular-nums',
                            row.netTone === 'in'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-700 dark:text-rose-300'
                          )}
                        >
                          {row.income || `-${row.expense}`}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                        {!hideColumn('date') && (
                          <MobileField label={t('date')} value={row.date} />
                        )}
                        {!hideColumn('person') && (
                          <MobileField label={t('person')} value={row.person} />
                        )}
                        {!hideColumn('method') && (
                          <MobileField label={te('paymentMethod')} value={row.method} />
                        )}
                        {!hideColumn('net') && (
                          <MobileField label={t('netUtility')} value={row.net} />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
              <div className="bg-muted/40 p-3">
                <p className="mb-2 text-[11px] font-semibold tracking-wide uppercase">
                  {t('totals')}
                </p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <MobileField label={t('cobro')} value={model.totals.received} />
                  <MobileField label={t('expenseAmountColumn')} value={model.totals.expenses} />
                  <MobileField label={t('netUtility')} value={model.totals.net} />
                  <MobileField label={t('receivable')} value={money(receivableTotal)} />
                  <MobileField label={t('payable')} value={money(payableTotal)} />
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      <DataTablePagination
        total={totalRows}
        page={currentPage}
        pageSize={pageSize}
        totalPages={totalPages}
        onNavigate={(params) => {
          if (params.page !== undefined) setPage(Number(params.page))
          if (params.pageSize !== undefined) setPageSize(Number(params.pageSize))
        }}
      />

      <Dialog open={showJobUtility} onOpenChange={setShowJobUtility}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-6xl">
          <DialogHeader>
            <DialogTitle>{t('jobUtilityTitle')}</DialogTitle>
            <DialogDescription>{t('jobUtilityNote')}</DialogDescription>
          </DialogHeader>
          <div className="overflow-hidden rounded-lg border">
            <Table className="text-xs">
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead className="px-3 py-2">{t('date')}</TableHead>
                  <TableHead className="px-3 py-2">{t('orderNumber')}</TableHead>
                  <TableHead className="px-3 py-2">{t('customer')}</TableHead>
                  <TableHead className="px-3 py-2 text-right">{t('laborDetail')}</TableHead>
                  <TableHead className="px-3 py-2 text-right">{t('planillaPm')}</TableHead>
                  <TableHead className="px-3 py-2 text-right">{t('materialUsed')}</TableHead>
                  <TableHead className="px-3 py-2 text-right">{t('jobUtility')}</TableHead>
                  <TableHead className="px-3 py-2 text-right">{t('paid')}</TableHead>
                  <TableHead className="px-3 py-2 text-right">{t('credit')}</TableHead>
                  <TableHead className="px-3 py-2 text-center">{t('status')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobModel.rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={10}
                      className="text-muted-foreground px-3 py-6 text-center"
                    >
                      {t('planillaEmpty')}
                    </TableCell>
                  </TableRow>
                ) : (
                  jobModel.rows.map((row) => (
                    <TableRow key={row.id} className="border-t">
                      <TableCell className="px-3 py-2 whitespace-nowrap">{row.date}</TableCell>
                      <TableCell className="px-3 py-2 font-mono whitespace-nowrap">
                        {row.orderNumber}
                      </TableCell>
                      <TableCell className="px-3 py-2">
                        <p className="max-w-[200px] truncate font-medium">{row.customer}</p>
                        {row.vehicle && (
                          <p className="text-muted-foreground max-w-[200px] truncate text-[10px]">
                            {row.vehicle}
                          </p>
                        )}
                        {row.materials && (
                          <p
                            className="text-muted-foreground max-w-[260px] truncate text-[10px]"
                            title={row.materials}
                          >
                            {row.materials}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right tabular-nums">
                        {row.labor}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right tabular-nums">
                        {row.partsCharged}
                      </TableCell>
                      <TableCell className="text-muted-foreground px-3 py-2 text-right tabular-nums">
                        {row.materialsCost}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right font-semibold tabular-nums">
                        {row.utility}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-300">
                        {row.paid}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'px-3 py-2 text-right tabular-nums',
                          row.credit !== money(0) &&
                            'bg-rose-500/10 font-medium text-rose-700 dark:text-rose-300'
                        )}
                      >
                        {row.credit}
                      </TableCell>
                      <TableCell className="px-3 py-2 text-center">
                        <StatusBadge tone={row.statusTone} label={row.status} />
                        {row.manuallyPaid && row.manualPaidMemo && (
                          <p className="mt-1 text-[10px] text-amber-600 dark:text-amber-300">
                            {row.manualPaidMemo}
                          </p>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
              <tfoot>
                <TableRow className="bg-muted/50 border-t-2 font-semibold">
                  <TableCell className="px-3 py-2" colSpan={3}>
                    {t('totals')}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {jobModel.totals.labor}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {jobModel.totals.partsCharged}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {jobModel.totals.materialsCost}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {jobModel.totals.utility}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {jobModel.totals.paid}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {jobModel.totals.credit}
                  </TableCell>
                  <TableCell className="px-3 py-2" />
                </TableRow>
              </tfoot>
            </Table>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowJobUtility(false)}>
              {t('cancel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function CashFlowDayRows({ day, columns }: { day: CashFlowDay; columns: CashColumn[] }) {
  return (
    <>
      <tr className="bg-muted/40">
        <td
          colSpan={columns.length}
          className="border-border/80 border border-l-2 border-l-sky-500/70 px-2 py-1.5 text-[11px] font-semibold tracking-wide uppercase"
        >
          {day.dayLabel} — {day.dateLabel}
        </td>
      </tr>
      {day.rows.map((row) => (
        <tr key={row.id} className="hover:bg-muted/30 align-top">
          {columns.map((column) => (
            <CashFlowCell key={column.key} column={column} row={row} />
          ))}
        </tr>
      ))}
    </>
  )
}

function CashFlowCell({ column, row }: { column: CashColumn; row: CashFlowRow }) {
  if (column.key === 'typeLabel') {
    return (
      <td className="border-border/80 border px-2 py-1.5 text-center whitespace-nowrap">
        <Badge
          variant="outline"
          className={cn(
            'rounded px-1.5 py-0 text-[10px] font-semibold',
            row.type === 'payment'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : row.type === 'inventory'
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          )}
        >
          {row.typeLabel}
        </Badge>
      </td>
    )
  }
  const value = row[column.key]
  return (
    <td
      className={cn(
        'border-border/80 border px-2 py-1.5',
        column.align === 'right' && 'text-right tabular-nums',
        column.align === 'center' && 'text-center',
        (column.key === 'detail' || column.key === 'customer' || column.key === 'person') &&
          'whitespace-pre-line',
        column.key === 'income' && value && 'font-medium text-emerald-700 dark:text-emerald-300',
        column.key === 'expense' && value && 'font-medium text-rose-700 dark:text-rose-300',
        column.key === 'net' &&
          (row.netTone === 'in'
            ? 'font-medium text-emerald-700 dark:text-emerald-300'
            : 'font-medium text-rose-700 dark:text-rose-300')
      )}
    >
      {value}
    </td>
  )
}

function StatusBadge({
  tone,
  label,
}: {
  tone: 'pending' | 'partial' | 'paid'
  label: string
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'rounded px-1.5 py-0 text-[10px] font-semibold',
        tone === 'paid'
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          : tone === 'partial'
            ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
      )}
    >
      {label}
    </Badge>
  )
}

function MobileField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="whitespace-pre-line text-right font-medium tabular-nums">{value}</span>
    </div>
  )
}

function SummaryMetric({
  label,
  value,
  tone,
  hint,
}: {
  label: string
  value: string
  tone?: 'rose' | 'emerald' | 'amber'
  hint?: string
}) {
  return (
    <div className="bg-card rounded-lg border p-3">
      <p className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">
        {label}
      </p>
      <p
        className={cn(
          'mt-1 text-lg font-semibold tabular-nums',
          tone === 'rose' && 'text-rose-600 dark:text-rose-400',
          tone === 'emerald' && 'text-emerald-600 dark:text-emerald-400',
          tone === 'amber' && 'text-amber-600 dark:text-amber-400'
        )}
      >
        {value}
      </p>
      {hint && <p className="text-muted-foreground mt-0.5 text-[10px]">{hint}</p>}
    </div>
  )
}
