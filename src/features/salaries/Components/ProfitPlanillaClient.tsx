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
import { formatQuantity } from '@/lib/format-quantity'
import { cn } from '@/lib/utils'
import { getPaymentRecipients } from '@/features/payments/Actions/paymentRecipientActions'
import { getExpenses } from '@/features/expenses/Actions/expenseActions'
import { getInventoryPurchases } from '@/features/expenses/Actions/purchaseActions'
import {
  getJobProfitReport,
  type JobProfitRow,
} from '@/features/salaries/Actions/profitActions'
import { buildPlanillaModel, planillaStatusTone } from '@/features/salaries/Lib/planilla'
import type {
  ProfitPlanillaDay,
  ProfitPlanillaRow,
} from '@/features/salaries/Pdf/ProfitPlanillaPdf'
import { expenseCategories } from '@/features/expenses/Schema/expenseSchema'
import { addDaysIso, todayIso } from '@/features/salaries/Lib/salaryPeriod'

type StatusFilter = 'all' | 'pending' | 'partial' | 'paid'

type PeriodPurchase = {
  id: string
  status: string
  date: string
  amount: number
  supplier: string | null
  documentNumber: string | null
  spentBy: string | null
  items: { name: string; quantity: number }[]
}

type PeriodExpense = {
  id: string
  category: string
  description: string | null
  amount: number
  date: string
  paymentMethod: string | null
  spentBy: string | null
  receiptUrl: string | null
}

type BaseColumnKey =
  | 'date'
  | 'customer'
  | 'detail'
  | 'pu'
  | 'materials'
  | 'pm'
  | 'utility'
  | 'expenses'
  | 'expenseAmount'
  | 'spentBy'
  | 'orderNumber'
  | 'amount'
  | 'paid'
  | 'credit'
  | 'status'

type Column = {
  key: string
  label: string
  weight: number
  align?: 'left' | 'right' | 'center'
}

const getStatusTone = (job: JobProfitRow) => planillaStatusTone(job.workAmount, job.paid)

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
  const [jobs, setJobs] = useState<JobProfitRow[]>([])
  const [configuredRecipients, setConfiguredRecipients] = useState<string[]>([])
  const [periodExpenses, setPeriodExpenses] = useState<PeriodExpense[]>([])
  const [periodExpensesTotal, setPeriodExpensesTotal] = useState(0)
  const [periodPurchases, setPeriodPurchases] = useState<PeriodPurchase[]>([])
  const [expenseDialog, setExpenseDialog] = useState<'materials' | 'operating' | null>(null)
  const [showJobUtility, setShowJobUtility] = useState(false)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(
    () =>
      new Set([
        'expense:date',
        'expense:category',
        'expense:description',
        'expense:method',
        'expense:spentBy',
        'expense:amount',
      ])
  )
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [sheetSize, setSheetSize] = useState<'letter' | 'legal'>('legal')
  const [textSize, setTextSize] = useState<
    'xs' | 'small' | 'normal' | 'large' | 'xl'
  >('normal')

  useEffect(() => {
    setPage(1)
  }, [query, statusFilter, startDate, endDate, pageSize])

  const money = useCallback(
    (value: number) =>
      formatCurrency(value, currencyCode, currencyFormat, {
        trimZeroDecimals: true,
        hideCurrency: true,
      }),
    [currencyCode, currencyFormat]
  )

  const dateLabel = useCallback(
    (isoDate: string) =>
      formatDate(new Date(`${isoDate}T00:00:00`), dateFormat),
    [dateFormat]
  )

  const dayLabel = useCallback(
    (isoDate: string) =>
      new Intl.DateTimeFormat(locale, { weekday: 'long' })
        .format(new Date(`${isoDate}T12:00:00`))
        .toUpperCase(),
    [locale]
  )

  const expenseCategoryLabel = (value: string) =>
    (expenseCategories as readonly string[]).includes(value)
      ? te(`categories.${value}`)
      : value
  const expenseMethodLabel = (value: string) =>
    (['cash', 'transfer', 'card', 'qr', 'other'] as readonly string[]).includes(value)
      ? te(`paymentMethods.${value}`)
      : value
  const load = useCallback(
    async (from: string, to: string) => {
      setLoading(true)
      const [jobsResult, recipientsResult, expensesResult, purchasesResult] =
        await Promise.all([
          getJobProfitReport({ startDate: from, endDate: to }),
          getPaymentRecipients().catch(() => ({ success: false as const, data: [] })),
          getExpenses({ from, to }).catch(() => ({ success: false as const, data: null })),
          getInventoryPurchases({ from, to }).catch(() => ({
            success: false as const,
            data: null,
          })),
        ])
      setPeriodExpensesTotal(
        expensesResult.success && expensesResult.data ? expensesResult.data.total : 0
      )
      setPeriodExpenses(
        expensesResult.success && expensesResult.data ? expensesResult.data.expenses : []
      )
      setPeriodPurchases(
        purchasesResult.success && purchasesResult.data
          ? (purchasesResult.data.purchases as PeriodPurchase[])
          : []
      )
      if (jobsResult.success && jobsResult.data) setJobs(jobsResult.data.rows)
      setConfiguredRecipients(
        recipientsResult.success && recipientsResult.data
          ? recipientsResult.data.map((recipient) => recipient.name)
          : []
      )
      setLoading(false)
    },
    []
  )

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

  const filteredJobs = useMemo(() => {
    const search = query.trim().toLowerCase()
    return jobs.filter((job) => {
      if (!matchesQuery(job, search)) return false
      if (statusFilter !== 'all' && getStatusTone(job) !== statusFilter) return false
      return true
    })
  }, [jobs, query, statusFilter])

  const model = useMemo(() => {
    return buildPlanillaModel(filteredJobs, {
      configuredRecipients,
      unassignedLabel: t('unassigned'),
      money,
      date: dateLabel,
      dayLabel,
      statusLabel: (tone) =>
        t(tone === 'paid' ? 'paidStatus' : tone === 'partial' ? 'partial' : 'pending'),
      dayExpensesLabel: t('dayExpenses'),
      expensesTotal: periodExpensesTotal,
      expenses: periodExpenses.map((expense) => ({
        date: expense.date.slice(0, 10),
        category: expenseCategoryLabel(expense.category),
        description: expense.description ?? '',
        spentBy: expense.spentBy ?? '',
        amount: expense.amount,
        kind: 'operating' as const,
      })),
      purchases: periodPurchases
        .filter((purchase) => purchase.status === 'posted')
        .map((purchase) => ({
          date: purchase.date.slice(0, 10),
          category: t('inventoryPurchases'),
          description: [
            purchase.supplier,
            purchase.documentNumber,
            purchase.items.map((item) => `${item.name} ×${item.quantity}`).join(', '),
          ]
            .filter(Boolean)
            .join(' · '),
          spentBy: purchase.spentBy ?? '',
          amount: purchase.amount,
          kind: 'inventory' as const,
        })),
    })
  }, [
    filteredJobs,
    configuredRecipients,
    money,
    dateLabel,
    dayLabel,
    t,
    periodExpensesTotal,
    periodExpenses,
    periodPurchases,
  ])

  const jobUtilityRows = useMemo(
    () =>
      filteredJobs.map((job) => {
        const visibleParts = job.parts.filter((part) => part.showInPdf !== false)
        const partsCharged = visibleParts.reduce(
          (sum, part) => sum + (part.revenue ?? part.total),
          0
        )
        const materialsCost = visibleParts.reduce(
          (sum, part) => sum + part.unitCost * part.quantity,
          0
        )
        return {
          id: job.id,
          date: job.date,
          orderNumber: job.orderNumber,
          customer: job.customer || '-',
          labor: job.laborAmount,
          partsCharged,
          materialsCost,
          utility: job.laborAmount + partsCharged - materialsCost,
        }
      }),
    [filteredJobs]
  )
  const jobUtilityTotal = jobUtilityRows.reduce(
    (sum, row) => ({
      labor: sum.labor + row.labor,
      partsCharged: sum.partsCharged + row.partsCharged,
      materialsCost: sum.materialsCost + row.materialsCost,
      utility: sum.utility + row.utility,
    }),
    { labor: 0, partsCharged: 0, materialsCost: 0, utility: 0 }
  )

  const materialExpenses = useMemo(
    () =>
      filteredJobs.flatMap((job) =>
        job.parts
          .filter((part) => part.showInPdf !== false && part.unitCost * part.quantity > 0)
          .map((part, index) => ({
            id: `${job.id}-material-${index}`,
            date: job.date,
            category: t('materials'),
            description: `${part.name} · ${formatQuantity(part.quantity)}`,
            paymentMethod: null as string | null,
            amount: part.unitCost * part.quantity,
          }))
      ),
    [filteredJobs, t]
  )

  const baseColumns: Column[] = [
    { key: 'date', label: t('date'), weight: 5, align: 'center' },
    { key: 'customer', label: t('customer'), weight: 7 },
    { key: 'detail', label: t('detail'), weight: 15 },
    { key: 'pu', label: t('planillaPu'), weight: 5, align: 'right' },
    { key: 'materials', label: t('materials'), weight: 14 },
    { key: 'pm', label: t('planillaPm'), weight: 5, align: 'right' },
    { key: 'expenses', label: t('expensesColumn'), weight: 18 },
    { key: 'expenseAmount', label: t('expenseAmountColumn'), weight: 6, align: 'right' },
    { key: 'spentBy', label: t('spentBy'), weight: 10 },
    { key: 'orderNumber', label: t('orderNumber'), weight: 8, align: 'center' },
    { key: 'amount', label: t('workAmount'), weight: 6, align: 'right' },
    { key: 'utility', label: t('utility'), weight: 5, align: 'right' },
    { key: 'paid', label: t('paid'), weight: 5, align: 'right' },
    { key: 'credit', label: t('credit'), weight: 5, align: 'right' },
    { key: 'status', label: t('status'), weight: 7, align: 'center' },
  ]
  const recipientColumns: Column[] = model.recipients.map((name, index) => ({
    key: `recipient:${index}`,
    label: name,
    weight: 5,
    align: 'right',
  }))
  const pdfExpenseColumns: Column[] = [
    { key: 'expense:date', label: t('date'), weight: 1 },
    { key: 'expense:category', label: te('category'), weight: 1 },
    { key: 'expense:description', label: te('descriptionLabel'), weight: 1 },
    { key: 'expense:method', label: te('paymentMethod'), weight: 1 },
    { key: 'expense:spentBy', label: te('spentBy'), weight: 1 },
    { key: 'expense:amount', label: te('amount'), weight: 1 },
  ]
  const allColumns = [...baseColumns, ...recipientColumns]
  const visibleColumns = allColumns.filter((column) => !hiddenColumns.has(column.key))
  const visibleRecipients = recipientsFor(model.recipients, hiddenColumns)
  const hasRecipients = visibleRecipients.length > 0
  const renderColumns: Column[] = hasRecipients
    ? [
        ...visibleColumns.filter((column) => !column.key.startsWith('recipient:')),
        { key: 'recipients', label: t('receivedBy'), weight: 9, align: 'right' },
      ]
    : visibleColumns
  const totalWeight = renderColumns.reduce((sum, column) => sum + column.weight, 0)
  const hasAnyCredit = model.days.some((day) => day.rows.some((row) => Boolean(row.credit)))
  const hasAnyPaid = model.days.some((day) => day.rows.some((row) => Boolean(row.paid)))
  const totalRows = useMemo(
    () => model.days.reduce((sum, day) => sum + day.rows.length, 0),
    [model.days]
  )
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pagedDays = useMemo(() => {
    const flat = model.days.flatMap((day) =>
      day.rows.map((row) => ({ dateKey: day.dateKey, dayLabel: day.dayLabel, dateLabel: day.dateLabel, row }))
    )
    const start = (currentPage - 1) * pageSize
    const slice = flat.slice(start, start + pageSize)
    const grouped: ProfitPlanillaDay[] = []
    for (const item of slice) {
      const last = grouped[grouped.length - 1]
      if (last && last.dateKey && last.dateKey === item.dateKey) {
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
  const tableCellPx =
    textSize === 'xs'
      ? 9
      : textSize === 'small'
        ? 10
        : textSize === 'large'
          ? 12.5
          : textSize === 'xl'
            ? 14
            : 11
  const tableHeadPx =
    textSize === 'xs'
      ? 8
      : textSize === 'small'
        ? 9
        : textSize === 'large'
          ? 11.5
          : textSize === 'xl'
            ? 13
            : 10
  const tableStatusPx = Math.max(7, tableCellPx - 2)

  const toggleColumn = (key: string, visible: boolean) => {
    setHiddenColumns((current) => {
      const next = new Set(current)
      if (visible) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return (
    <div className={cn('space-y-4', !embedded && 'p-4 pt-0')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-primary/10 text-primary ring-primary/15 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{t('dailyProfit')}</h1>
            <p className="text-muted-foreground text-sm">{t('planillaSubtitle')}</p>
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
            value={statusFilter}
            onValueChange={(value) => setStatusFilter(value as StatusFilter)}
          >
            <SelectTrigger className="h-9 w-[150px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStatuses')}</SelectItem>
              <SelectItem value="pending">{t('pending')}</SelectItem>
              <SelectItem value="partial">{t('partial')}</SelectItem>
              <SelectItem value="paid">{t('paidStatus')}</SelectItem>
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
                {allColumns.map((column) => (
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
                <div className="border-t pt-2">
                  <p className="text-muted-foreground mb-1 px-1.5 text-[11px] font-medium">
                    {t('expenses')} (PDF)
                  </p>
                  {pdfExpenseColumns.map((column) => (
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
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <SummaryMetric
          label={t('utility')}
          value={model.totals.utility}
          tone={model.totals.utility.trim().startsWith('-') ? 'rose' : 'emerald'}
        />
        <SummaryMetric
          label={t('materialUsed')}
          value={model.totals.materialsCost}
          onClick={() => setExpenseDialog('materials')}
          action={t('viewDetail')}
        />
        <SummaryMetric
          label={t('operatingExpenses')}
          value={model.totals.routeExpenses}
          tone="rose"
          onClick={() => setExpenseDialog('operating')}
          action={t('viewDetail')}
        />
        <SummaryMetric
          label={t('inventoryPurchases')}
          value={model.totals.inventoryPurchases}
        />
        <SummaryMetric label={t('workAmount')} value={model.totals.amount} />
      </div>
      <div className="bg-card overflow-hidden rounded-xl border shadow-sm">
        {loading && jobs.length === 0 ? (
          <div className="flex items-center justify-center p-12">
            <Loader2 className="text-muted-foreground h-5 w-5 animate-spin" />
          </div>
        ) : totalRows === 0 ? (
          <div className="text-muted-foreground p-10 text-center text-sm">{t('planillaEmpty')}</div>
        ) : (
          <>
          <div
            className="hidden overflow-x-auto md:block [&_[data-status-cell]]:text-[length:var(--planilla-status-font)] [&_[data-status-cell]_*]:text-[length:var(--planilla-status-font)] [&_td]:text-[length:var(--planilla-table-font)] [&_td_span]:text-[length:var(--planilla-table-font)] [&_th]:text-[length:var(--planilla-head-font)]"
            style={
              {
                '--planilla-head-font': `${tableHeadPx}px`,
                '--planilla-table-font': `${tableCellPx}px`,
                '--planilla-status-font': `${tableStatusPx}px`,
              } as CSSProperties
            }
          >
            <table className="w-full table-fixed border-collapse text-[11px]">
              <colgroup>
                {renderColumns.map((column) => (
                  <col key={column.key} style={{ width: `${totalWeight > 0 ? (column.weight / totalWeight) * 100 : 0}%` }} />
                ))}
              </colgroup>
              <thead>
                <tr className="bg-muted/50">
                  {renderColumns.map((column) => (
                    <th
                      key={column.key}
                      className="border-border/80 border px-1.5 py-1.5 text-center text-[10px] leading-tight font-semibold"
                    >
                      {column.key === 'recipients' ? (
                        <>
                          <span className="block">{column.label}</span>
                          <span className="text-muted-foreground block text-[8px] font-normal">
                            {t('receivedByDetail')}
                          </span>
                        </>
                      ) : (
                        column.label
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pagedDays.map((day) => (
                  <DayRows
                    key={`${day.dateLabel}-${day.dayLabel}-${currentPage}`}
                    day={day}
                    visibleColumns={renderColumns}
                    visibleRecipients={visibleRecipients}
                  />
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-muted/70 border-t-2">
                  {renderColumns.map((column, index) => {
                    if (column.key === 'recipients') {
                      return (
                        <td
                          key={column.key}
                          className="border-border/80 border px-2 py-2"
                        />
                      )
                    }
                    if (column.key === 'pm') {
                      return (
                        <td
                          key={column.key}
                          className="border-border/80 border px-2 py-2 text-right font-semibold tabular-nums"
                        >
                          {model.totals.pm}
                        </td>
                      )
                    }
                    if (column.key === 'utility') {
                      return (
                        <td
                          key={column.key}
                          className="border-border/80 border px-2 py-2 text-right font-semibold tabular-nums"
                        >
                          {model.totals.utility}
                        </td>
                      )
                    }
                    if (column.key === 'expenseAmount') {
                      return (
                        <td
                          key={column.key}
                          className="border-border/80 border px-2 py-2 text-right font-semibold tabular-nums text-rose-700 dark:text-rose-300"
                        >
                          {model.totals.expenses}
                        </td>
                      )
                    }
                    if (column.key === 'expenses') {
                      return (
                        <td key={column.key} className="border-border/80 border px-2 py-2" />
                      )
                    }
                    if (column.key === 'amount') {
                      return (
                        <td
                          key={column.key}
                          className="border-border/80 border px-2 py-2 text-right font-semibold tabular-nums"
                        >
                          {model.totals.amount}
                        </td>
                      )
                    }
                    if (column.key === 'paid') {
                      return (
                        <td
                          key={column.key}
                          className={cn(
                            'border-border/80 border px-2 py-2 text-right font-semibold tabular-nums',
                            hasAnyPaid && 'text-emerald-700 dark:text-emerald-300'
                          )}
                        >
                          {model.totals.paid}
                        </td>
                      )
                    }
                    if (column.key === 'credit') {
                      return (
                        <td
                          key={column.key}
                          className={cn(
                            'border-border/80 border px-2 py-2 text-right font-semibold tabular-nums',
                            hasAnyCredit &&
                              'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                          )}
                        >
                          {model.totals.credit}
                        </td>
                      )
                    }
                    return (
                      <td
                        key={column.key}
                        className="border-border/80 border px-2 py-2 font-semibold"
                      >
                        {index === 0 ? t('totals') : ''}
                      </td>
                    )
                  })}
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="divide-y md:hidden">
            {pagedDays.map((day) => (
              <div key={`${day.dateLabel}-${day.dayLabel}-${currentPage}`}>
                <div className="border-l-2 border-sky-500/70 bg-muted/40 px-3 py-2 text-[11px] font-semibold tracking-wide uppercase">
                  {day.dayLabel} · {day.dateLabel}
                </div>
                {day.rows.map((row, rowIndex) => (
                  <div
                    key={`${row.orderNumber}-${rowIndex}`}
                    className={cn(
                      'space-y-2 border-b p-3 last:border-b-0',
                      row.isDayExpenses && 'bg-sky-500/[0.07] dark:bg-sky-400/[0.09]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {!hiddenColumns.has('customer') && (
                          <p className="truncate text-sm font-semibold">{row.customer}</p>
                        )}
                        {(!hiddenColumns.has('orderNumber') || !hiddenColumns.has('date')) && (
                          <p className="text-muted-foreground text-[11px]">
                            {[
                              hiddenColumns.has('orderNumber') ? null : row.orderNumber,
                              hiddenColumns.has('date') ? null : row.date || day.dateLabel,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                      {!hiddenColumns.has('status') && row.status && (
                        <StatusBadge tone={row.statusTone} label={row.status} />
                      )}
                    </div>
                    {!hiddenColumns.has('detail') && (
                      <p className="whitespace-pre-line text-xs">{row.detail}</p>
                    )}
                    {!hiddenColumns.has('materials') && row.materials && (
                      <p className="text-muted-foreground whitespace-pre-line text-[11px]">
                        {row.materials}
                      </p>
                    )}
                    {!hiddenColumns.has('expenses') &&
                      (row.expenseItems?.length ? (
                        <div className="space-y-0.5 text-[11px] text-rose-700 dark:text-rose-300">
                          {row.expenseItems.map((expense, expenseIndex) => (
                            <div
                              key={expenseIndex}
                              className="flex items-baseline justify-between gap-3"
                            >
                              <span className="min-w-0 truncate">{expense.label}</span>
                              <span className="shrink-0 font-medium tabular-nums">
                                {expense.amount}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        row.expenses && (
                          <p className="whitespace-pre-line text-[11px] text-rose-700 dark:text-rose-300">
                            {row.expenses}
                          </p>
                        )
                      ))}
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                      {!hiddenColumns.has('pu') && (
                        <MobileField label={t('planillaPu')} value={row.pu} />
                      )}
                      {!hiddenColumns.has('pm') && (
                        <MobileField label={t('planillaPm')} value={row.pm || '-'} />
                      )}
                      {!hiddenColumns.has('amount') && (
                        <MobileField label={t('workAmount')} value={row.amount} />
                      )}
                      {!hiddenColumns.has('utility') && (
                        <MobileField label={t('utility')} value={row.utility} />
                      )}
                      {!hiddenColumns.has('paid') && (
                        <MobileField label={t('paid')} value={row.paid || '-'} />
                      )}
                      {!hiddenColumns.has('credit') && (
                        <MobileField label={t('credit')} value={row.credit || '-'} />
                      )}
                      {!hiddenColumns.has('expenseAmount') && row.expenseAmount && (
                        <MobileField label={t('expenseAmountColumn')} value={row.expenseAmount} />
                      )}
                    </div>
                    {visibleRecipients.length > 0 && (
                      <div className="flex flex-wrap gap-x-3 gap-y-1 border-t pt-2 text-xs">
                        {visibleRecipients.map((recipient) => {
                          const index = Number(recipient.key.split(':')[1])
                          const value = row.payments[index]
                          return value ? (
                            <span key={recipient.key}>
                              <span className="text-muted-foreground">{recipient.name}:</span>{' '}
                              {value}
                            </span>
                          ) : null
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
            <div className="bg-muted/40 p-3">
              <p className="mb-2 text-[11px] font-semibold tracking-wide uppercase">
                {t('totals')}
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                {!hiddenColumns.has('amount') && (
                  <MobileField label={t('workAmount')} value={model.totals.amount} />
                )}
                {!hiddenColumns.has('utility') && (
                  <MobileField label={t('utility')} value={model.totals.utility} />
                )}
                {!hiddenColumns.has('paid') && (
                  <MobileField label={t('paid')} value={model.totals.paid} />
                )}
                {!hiddenColumns.has('credit') && (
                  <MobileField label={t('credit')} value={model.totals.credit} />
                )}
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

      <Dialog
        open={expenseDialog !== null}
        onOpenChange={(open) => {
          if (!open) setExpenseDialog(null)
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {expenseDialog === 'materials' ? t('materialUsed') : t('operatingExpenses')}
            </DialogTitle>
            <DialogDescription>{t('expenseDetailDescription')}</DialogDescription>
          </DialogHeader>
          {(expenseDialog === 'materials' ? materialExpenses.length : periodExpenses.length) === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">{te('empty')}</p>
          ) : (
            <div className="overflow-hidden rounded-lg border">
              <table className="w-full text-xs">
                <thead className="bg-muted/40">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">{t('date')}</th>
                    <th className="px-3 py-2 text-left font-medium">{te('category')}</th>
                    <th className="px-3 py-2 text-left font-medium">{te('descriptionLabel')}</th>
                    <th className="px-3 py-2 text-left font-medium">{te('paymentMethod')}</th>
                    <th className="px-3 py-2 text-left font-medium">{te('spentBy')}</th>
                    <th className="px-3 py-2 text-right font-medium">{te('amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {expenseDialog === 'materials' && materialExpenses.map((expense) => (
                    <tr key={expense.id} className="border-t">
                      <td className="px-3 py-2 whitespace-nowrap">
                        {dateLabel(expense.date.slice(0, 10))}
                      </td>
                      <td className="px-3 py-2">{expense.category}</td>
                      <td className="text-muted-foreground px-3 py-2">{expense.description}</td>
                      <td className="text-muted-foreground px-3 py-2">-</td>
                      <td className="text-muted-foreground px-3 py-2">-</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {money(expense.amount)}
                      </td>
                    </tr>
                  ))}
                  {expenseDialog === 'operating' && periodExpenses.map((expense) => (
                    <tr key={expense.id} className="border-t">
                      <td className="px-3 py-2 whitespace-nowrap">
                        {dateLabel(expense.date.slice(0, 10))}
                      </td>
                      <td className="px-3 py-2">{expenseCategoryLabel(expense.category)}</td>
                      <td className="text-muted-foreground px-3 py-2">
                        {expense.description || expenseCategoryLabel(expense.category)}
                      </td>
                      <td className="text-muted-foreground px-3 py-2">
                        {expense.paymentMethod ? expenseMethodLabel(expense.paymentMethod) : '-'}
                      </td>
                      <td className="text-muted-foreground px-3 py-2">{expense.spentBy || '-'}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">
                        {money(expense.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <DialogFooter className="items-center justify-between sm:justify-between">
            <span className="text-sm font-medium">
              {expenseDialog === 'materials' ? t('materialsExpenses') : t('operatingExpenses')}
            </span>
            <span className="font-semibold tabular-nums">
              {expenseDialog === 'materials'
                ? model.totals.materialsCost
                : model.totals.routeExpenses}
            </span>
            <Button variant="outline" onClick={() => setExpenseDialog(null)}>
              {t('cancel')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showJobUtility} onOpenChange={setShowJobUtility}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-4xl">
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
                  <TableHead className="px-3 py-2 text-right">{t('planillaPu')}</TableHead>
                  <TableHead className="px-3 py-2 text-right">{t('planillaPm')}</TableHead>
                  <TableHead className="px-3 py-2 text-right">{t('materialUsed')}</TableHead>
                  <TableHead className="px-3 py-2 text-right">{t('jobUtility')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {jobUtilityRows.map((row) => (
                  <TableRow key={row.id} className="border-t">
                    <TableCell className="px-3 py-2 whitespace-nowrap">{row.date}</TableCell>
                    <TableCell className="px-3 py-2 font-mono whitespace-nowrap">
                      {row.orderNumber}
                    </TableCell>
                    <TableCell className="max-w-[180px] truncate px-3 py-2">
                      {row.customer}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right tabular-nums">
                      {money(row.labor)}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right tabular-nums">
                      {money(row.partsCharged)}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                      {money(row.materialsCost)}
                    </TableCell>
                    <TableCell className="px-3 py-2 text-right font-semibold tabular-nums">
                      {money(row.utility)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <tfoot>
                <TableRow className="border-t-2 bg-muted/50 font-semibold">
                  <TableCell className="px-3 py-2" colSpan={3}>
                    {t('totals')}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {money(jobUtilityTotal.labor)}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {money(jobUtilityTotal.partsCharged)}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {money(jobUtilityTotal.materialsCost)}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {money(jobUtilityTotal.utility)}
                  </TableCell>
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

function recipientsFor(recipients: string[], hidden: Set<string>) {
  return recipients
    .map((name, index) => ({ name, key: `recipient:${index}` }))
    .filter((recipient) => !hidden.has(recipient.key))
}

function DayRows({
  day,
  visibleColumns,
  visibleRecipients = [],
}: {
  day: ProfitPlanillaDay
  visibleColumns: Column[]
  visibleRecipients?: { name: string; key: string }[]
}) {
  return (
    <>
      <tr className="bg-muted/40">
        <td
          colSpan={visibleColumns.length}
          className="border-border/80 border border-l-2 border-l-sky-500/70 px-2 py-1.5 text-[11px] font-semibold tracking-wide uppercase"
        >
          {day.dayLabel} · {day.dateLabel}
        </td>
      </tr>
      {day.rows.map((row, rowIndex) => (
        <tr
          key={`${row.orderNumber}-${rowIndex}`}
          className={cn(
            'hover:bg-muted/30 align-top',
            row.isDayExpenses && 'bg-sky-500/[0.07] dark:bg-sky-400/[0.09]'
          )}
        >
          {visibleColumns.map((column) => (
            <PlanillaCell
              key={column.key}
              column={column}
              row={row}
              visibleRecipients={visibleRecipients}
            />
          ))}
        </tr>
      ))}
    </>
  )
}

function PlanillaCell({
  column,
  row,
  visibleRecipients = [],
}: {
  column: Column
  row: ProfitPlanillaRow
  visibleRecipients?: { name: string; key: string }[]
}) {
  if (column.key === 'recipients') {
    const entries = visibleRecipients
      .map((recipient) => ({
        name: recipient.name,
        value: row.payments[Number(recipient.key.split(':')[1])] || '',
      }))
      .filter((entry) => entry.value)
    return (
      <td className="border-border/80 border px-2 py-1.5">
        {entries.length === 0 ? (
          <span className="text-muted-foreground block text-center">—</span>
        ) : (
          <div className="space-y-0.5">
            {entries.map((entry) => (
              <div
                key={entry.name}
                className="flex items-baseline justify-between gap-2"
              >
                <span className="text-muted-foreground min-w-0 truncate">
                  {entry.name}
                </span>
                <span className="shrink-0 font-medium tabular-nums">{entry.value}</span>
              </div>
            ))}
          </div>
        )}
      </td>
    )
  }
  if (column.key.startsWith('recipient:')) {
    const index = Number(column.key.split(':')[1])
    return (
      <td className="border-border/80 border px-2 py-1.5 text-right tabular-nums">
        {row.payments[index] || ''}
      </td>
    )
  }

  if (column.key === 'expenses' && row.expenseItems?.length) {
    return (
      <td className="border-border/80 border px-2 py-1.5">
        <div className="space-y-0.5">
          {row.expenseItems.map((expense, index) => (
            <div key={index} className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-[10px]" title={expense.label}>{expense.label}</span>
              <span className="shrink-0 text-[10px] font-medium tabular-nums">
                {expense.amount}
              </span>
            </div>
          ))}
        </div>
      </td>
    )
  }
  const value =
    column.key === 'status' ? (
      row.status ? <StatusBadge tone={row.statusTone} label={row.status} /> : null
    ) : (
      row[column.key as BaseColumnKey] || ''
    )

  return (
    <td
      data-status-cell={column.key === 'status' ? 'true' : undefined}
      className={cn(
        'border-border/80 border px-2 py-1.5',
        column.align === 'right' && 'text-right tabular-nums',
        column.align === 'center' && 'text-center',
        column.key === 'credit' && row.credit
          ? 'bg-rose-500/10 font-medium text-rose-700 dark:text-rose-300'
          : '',
        (column.key === 'detail' ||
          column.key === 'materials' ||
          column.key === 'expenses' ||
          column.key === 'spentBy' ||
          column.key === 'expenseAmount') &&
          'whitespace-pre-line',
        column.key === 'status' && 'whitespace-nowrap',
        column.key === 'paid' && row.paid && 'font-medium text-emerald-700 dark:text-emerald-300',
        column.key === 'utility' &&
          row.utility.trim().startsWith('-') &&
          'text-rose-700 dark:text-rose-300'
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
  onClick,
  action,
}: {
  label: string
  value: string
  tone?: 'rose' | 'emerald'
  onClick?: () => void
  action?: string
}) {
  const content = (
    <>
      <p className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">
        {label}
      </p>
      <p
        className={cn(
          'mt-1 text-lg font-semibold tabular-nums',
          tone === 'rose' && 'text-rose-600 dark:text-rose-400',
          tone === 'emerald' && 'text-emerald-600 dark:text-emerald-400'
        )}
      >
        {value}
      </p>
      {action && <p className="text-primary mt-1 text-[10px] font-medium">{action}</p>}
    </>
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="bg-card hover:border-primary/40 rounded-lg border p-3 text-left transition-colors"
      >
        {content}
      </button>
    )
  }

  return <div className="bg-card rounded-lg border p-3">{content}</div>
}















