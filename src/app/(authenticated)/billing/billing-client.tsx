'use client'

import { DEFAULT_CURRENCY_CODE } from '@/lib/currencies'
import { useTableKeyboardNav } from '@/hooks/use-table-keyboard-nav'
import { interactiveRow } from '@/lib/interactive-row'
import { useDebouncedSearch } from '@/hooks/use-debounced-search'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import Link from 'next/link'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useFormatDate } from '@/lib/use-format-date'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DataTablePagination } from '@/components/data-table-pagination'
import { TableCellLink } from '@/components/table-cell-link'
import {
  Loader2,
  Search,
  DollarSign,
  TrendingUp,
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronsUpDown,
  EyeOff,
  Receipt,
  Plus,
  Printer,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { deliveryState } from '@/features/billing/Lib/deliveryState'
import { useFormatCurrency } from '@/components/currency-settings-context'
import { useRememberedSort } from '@/hooks/use-remembered-sort'
import { rememberCompletedOnly } from '@/lib/completed-only-preference'
import { ListEmpty } from '@/components/list-empty'
import { getBillingSearchSuggestions } from '@/features/billing/Actions/billingActions'

interface BillingRecord {
  id: string
  title: string
  invoiceNumber: string | null
  serviceDate: Date
  startDateTime: Date | null
  totalAmount: number
  totalPaid: number
  status: string
  workStatus: string
  /** When the invoice first reached the customer, by mail or by link. */
  sentAt: string | Date | null
  viewCount: number
  lastViewedAt: string | Date | null
  recipientPayments: Record<string, number>
  vehicle: {
    id: string
    make: string
    model: string
    year: number
    licensePlate: string | null
  } | null
  customer: {
    id: string
    name: string
  } | null
}

interface PaginatedBillingData {
  records: BillingRecord[]
  recipients?: string[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  summary: {
    totalRevenue: number
    totalPaid: number
    outstanding: number
    paidCount: number
    unpaidCount: number
    partialCount: number
  }
}

interface BillingSuggestion {
  id: string
  invoiceNumber: string | null
  title: string
  date: Date
  vehicleId: string | null
  customerName: string
  vehicleMake: string
  vehicleModel: string
  vehicleYear: number | null
  vehiclePlate: string
}

interface BillingClientProps {
  data: PaginatedBillingData
  currencyCode?: string
  search: string
  statusFilter: string
  deliveryFilter: string
  kindFilter: string
  /** Only work orders marked completed. */
  completedOnly?: boolean
  fromFilter?: string
  toFilter?: string
  unassignedOnly?: boolean
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

const KIND_OPTIONS = [
  { labelKey: 'history.kindAll', value: 'all' },
  { labelKey: 'history.kindMechanics', value: 'vehicle' },
  { labelKey: 'history.kindBrakes', value: 'brakes' },
  { labelKey: 'history.kindWash', value: 'wash' },
  { labelKey: 'history.kindParts', value: 'parts' },
] as const

const STATUS_TABS = [
  { titleKey: 'history.statusAll', value: 'all' },
  { titleKey: 'history.statusPaid', value: 'paid' },
  { titleKey: 'history.statusPartial', value: 'partial' },
  { titleKey: 'history.statusUnpaid', value: 'unpaid' },
] as const

export default function BillingClient({
  data,
  currencyCode = DEFAULT_CURRENCY_CODE,
  search,
  statusFilter,
  deliveryFilter,
  kindFilter,
  completedOnly = false,
  fromFilter = '',
  toFilter = '',
  unassignedOnly = false,
  sortBy = '',
  sortOrder = 'desc',
}: BillingClientProps) {
  const formatCurrency = useFormatCurrency()
  const router = useRouter()
  const t = useTranslations('billing')
  const tWorkOrders = useTranslations('workOrders.list')
  const tStatus = useTranslations('service.basicInfo.statusOptions')
  const tDates = useTranslations('expenses')
  const { formatDate } = useFormatDate()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [suggestions, setSuggestions] = useState<BillingSuggestion[]>([])
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [suggestionsLoading, setSuggestionsLoading] = useState(false)
  const [suggestionIndex, setSuggestionIndex] = useState(-1)
  const suggestionReqRef = useRef(0)
  const [fromValue, setFromValue] = useState(fromFilter)
  const [toValue, setToValue] = useState(toFilter)
  const [selectedRecipients, setSelectedRecipients] = useState<string[]>([])
  const tableNav = useTableKeyboardNav()
  useRememberedSort('billing')

  const createQueryString = useCallback(
    (params: Record<string, string>) => {
      const newParams = new URLSearchParams(searchParams.toString())
      for (const [key, value] of Object.entries(params)) {
        if (value) {
          newParams.set(key, value)
        } else {
          newParams.delete(key)
        }
      }
      return newParams.toString()
    },
    [searchParams]
  )

  const handleSort = useCallback(
    (column: string) => {
      const newOrder = sortBy === column && sortOrder === 'asc' ? 'desc' : 'asc'
      startTransition(() => {
        router.push(
          `${pathname}?${createQueryString({ sortBy: column, sortOrder: newOrder, page: '1' })}`
        )
      })
    },
    [createQueryString, pathname, router, sortBy, sortOrder]
  )

  const SortIcon = ({ column }: { column: string }) => {
    if (sortBy !== column) return <ArrowUpDown className="ml-1 h-3 w-3 opacity-50" />
    return sortOrder === 'asc' ? (
      <ArrowUp className="ml-1 h-3 w-3" />
    ) : (
      <ArrowDown className="ml-1 h-3 w-3" />
    )
  }

  const handleStatusChange = (status: string) => {
    startTransition(() => {
      router.push(
        `${pathname}?${createQueryString({
          status: status === 'all' ? '' : status,
          page: '1',
        })}`
      )
    })
  }

  const handleKindChange = (kind: string) => {
    startTransition(() => {
      router.push(
        `${pathname}?${createQueryString({
          kind: kind === 'all' ? '' : kind,
          page: '1',
        })}`
      )
    })
  }

  // Live search: filters as you type, no Enter required. Submitting the
  // form (Enter) commits immediately, bypassing the debounce.
  const {
    value: searchValue,
    setValue: setSearchValue,
    commitNow: handleSearch,
    cancelPending: cancelPendingSearch,
  } = useDebouncedSearch(search, (term) => {
    startTransition(() => {
      router.push(
        `${pathname}?${createQueryString({
          search: term ?? '',
          page: '1',
        })}`
      )
    })
  })

  useEffect(() => {
    const term = searchValue.trim()
    if (!term) {
      suggestionReqRef.current += 1
      setSuggestions([])
      setSuggestionsLoading(false)
      setSuggestionIndex(-1)
      return
    }
    setSuggestionsLoading(true)
    const requestId = ++suggestionReqRef.current
    const timer = setTimeout(() => {
      getBillingSearchSuggestions(term)
        .then((result) => {
          if (suggestionReqRef.current !== requestId) return
          setSuggestions(result.success && result.data ? result.data : [])
          setSuggestionIndex(-1)
        })
        .catch(() => {
          if (suggestionReqRef.current !== requestId) return
          setSuggestions([])
          setSuggestionIndex(-1)
        })
        .finally(() => {
          if (suggestionReqRef.current !== requestId) return
          setSuggestionsLoading(false)
        })
    }, 150)
    return () => clearTimeout(timer)
  }, [searchValue])

  const openSuggestion = (suggestion: BillingSuggestion) => {
    cancelPendingSearch()
    setSuggestionsOpen(false)
    setSuggestionIndex(-1)
    router.push(
      suggestion.vehicleId
        ? `/vehicles/${suggestion.vehicleId}/service/${suggestion.id}`
        : `/sales/${suggestion.id}`
    )
  }

  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (suggestionsOpen && searchValue.trim()) {
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setSuggestionIndex((current) =>
          suggestions.length === 0 ? -1 : (current + 1) % suggestions.length
        )
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setSuggestionIndex((current) =>
          suggestions.length === 0
            ? -1
            : current <= 0
              ? suggestions.length - 1
              : current - 1
        )
        return
      }
      if (event.key === 'Enter' && suggestionIndex >= 0 && suggestions[suggestionIndex]) {
        event.preventDefault()
        openSuggestion(suggestions[suggestionIndex])
        return
      }
      if (event.key === 'Escape') {
        setSuggestionsOpen(false)
        setSuggestionIndex(-1)
        return
      }
    }
    tableNav.searchInputProps.onKeyDown(event)
  }

  const handleNavigate = (params: Record<string, string | number | undefined>) => {
    const merged: Record<string, string> = {}
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') {
        merged[key] = String(value)
      }
    }
    startTransition(() => {
      router.push(`${pathname}?${createQueryString(merged)}`)
    })
  }

  const handleRowClick = (record: BillingRecord) => {
    router.push(
      record.vehicle ? `/vehicles/${record.vehicle.id}/service/${record.id}` : `/sales/${record.id}`
    )
  }

  useEffect(() => setFromValue(fromFilter), [fromFilter])
  useEffect(() => setToValue(toFilter), [toFilter])

  const handleDateChange = (field: 'from' | 'to', value: string) => {
    const nextFrom = field === 'from' ? value : fromValue
    const nextTo = field === 'to' ? value : toValue
    if (field === 'from') setFromValue(value)
    else setToValue(value)
    startTransition(() => {
      router.push(
        `${pathname}?${createQueryString({
          from: nextFrom,
          to: nextTo,
          page: '1',
        })}`
      )
    })
  }

  const handleUnassignedToggle = () => {
    startTransition(() => {
      router.push(
        `${pathname}?${createQueryString({
          unassigned: unassignedOnly ? '' : '1',
          page: '1',
        })}`
      )
    })
  }

  const handlePrint = () => {
    const params = new URLSearchParams()
    const term = searchValue.trim()
    if (term) params.set('search', term)
    if (statusFilter && statusFilter !== 'all') params.set('status', statusFilter)
    if (deliveryFilter) params.set('delivery', deliveryFilter)
    if (kindFilter) params.set('kind', kindFilter)
    if (completedOnly) params.set('completed', '1')
    if (unassignedOnly) params.set('unassigned', '1')
    if (fromValue) params.set('from', fromValue)
    if (toValue) params.set('to', toValue)
    for (const recipient of selectedRecipients) {
      params.append('recipientCol', recipient || '__unassigned__')
    }
    if (sortBy) params.set('sortBy', sortBy)
    if (sortOrder) params.set('sortOrder', sortOrder)
    const query = params.toString()
    window.open(
      `/api/protected/reports/billing-pdf${query ? `?${query}` : ''}`,
      '_blank',
      'noopener,noreferrer'
    )
  }

  const fmt = (amount: number) => formatCurrency(amount, currencyCode)
  const fmtCompact = (amount: number) =>
    formatCurrency(amount, currencyCode, { hideCurrency: true })
  const workStatusLabel = (value: string) => {
    const key = { pending: 'pending', 'in-progress': 'in_progress', 'waiting-parts': 'waiting_parts', completed: 'completed' }[value]
    return key ? tStatus(key) : value
  }
  const workStatusClass = (value: string) =>
    ({
      pending: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-700 dark:text-yellow-300',
      'in-progress': 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
      'waiting-parts': 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300',
      completed: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    })[value] ?? ''
  const recipients = data.recipients ?? []
  const visibleRecipients = recipients.filter((recipient) =>
    selectedRecipients.includes(recipient)
  )
  const recipientLabel = (name: string) => (name ? name : t('history.unassigned'))

  // Its own axis, kept out of the payment tabs: "unpaid" and "never opened"
  // are different questions and a workshop chasing one often wants both.
  const handleDeliveryToggle = () => {
    startTransition(() => {
      router.push(
        `${pathname}?${createQueryString({
          delivery: deliveryFilter === 'unviewed' ? '' : 'unviewed',
          page: '1',
        })}`
      )
    })
  }

  // Remembered in a cookie as well as put in the URL, so the list opens the
  // same way next time without anybody asking for it.
  const handleCompletedToggle = () => {
    const next = !completedOnly
    rememberCompletedOnly('billing', next)
    startTransition(() => {
      router.push(`${pathname}?${createQueryString({ completed: next ? '1' : '0', page: '1' })}`)
    })
  }

  const getStatusBadge = (status: string) => {
    switch (status.toLowerCase()) {
      case 'paid':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[9px]">
            {t('history.statusPaid')}
          </Badge>
        )
      case 'partial':
        return (
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 text-[9px]">
            {t('history.statusPartial')}
          </Badge>
        )
      case 'unpaid':
        return (
          <Badge className="bg-red-100 text-red-800 hover:bg-red-100 text-[9px]">
            {t('history.statusUnpaid')}
          </Badge>
        )
      default:
        return <Badge variant="secondary">{status}</Badge>
    }
  }

  /**
   * How far the invoice got to the customer. Payment status answers whether
   * the money arrived; this answers whether the invoice was ever opened, so
   * one that went out days ago and has never been read can be chased.
   *
   * A mail with the PDF attached is read in the mail client and leaves no
   * trace here, so "sent" on those means sent, not unread.
   */
  const getDeliveryBadge = (record: BillingRecord) => {
    const state = deliveryState(record)
    if (state === 'viewed') {
      const seen = record.lastViewedAt ? formatDate(new Date(record.lastViewedAt)) : ''
      return (
        <Badge
          className="bg-sky-100 text-sky-800 hover:bg-sky-100 text-[9px]"
          title={seen ? t('history.deliveryViewedOn', { date: seen }) : undefined}
        >
          {t('history.deliveryViewed')}
        </Badge>
      )
    }
    if (state === 'sent') {
      return <Badge variant="outline" className="text-[9px]">{t('history.deliverySent')}</Badge>
    }
    return <span className="text-muted-foreground">{'\u2014'}</span>
  }

  const getBalanceColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'paid':
        return 'text-emerald-600'
      case 'partial':
        return 'text-amber-600'
      case 'unpaid':
        return 'text-red-600'
      default:
        return ''
    }
  }

  // Invoices come from work orders, so the empty list points at making one.
  const emptyState = (bare: boolean) =>
    search ? (
      <p className="p-8 text-center text-sm text-muted-foreground">{t('history.noRecords')}</p>
    ) : (
      <ListEmpty
        bare={bare}
        icon={Receipt}
        title={t('history.noRecords')}
        action={
          <Button onClick={() => router.push('/work-orders?new=1')} className="w-full sm:w-auto">
            <Plus className="mr-1 h-4 w-4" />
            {tWorkOrders('newWorkOrder')}
          </Button>
        }
      />
    )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      {/* Navigation */}
      <div className="flex shrink-0 items-center gap-3">
        <Button variant="outline" size="sm" disabled>
          {t('history.title')}
        </Button>
        <Link href="/billing/recurring">
          <Button variant="outline" size="sm">
            {t('history.recurring')}
          </Button>
        </Link>
      </div>

      {/* Summary Cards — hidden below md so the invoice list is what a phone
          or portrait tablet opens on. */}
      <div className="hidden shrink-0 gap-3 md:grid md:grid-cols-3">
        <Card className="border-sky-500/20 from-sky-500/[0.07] to-card bg-gradient-to-br shadow-sm ring-1 ring-sky-500/10">
          <CardContent className="flex items-center gap-3 px-4 py-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/10">
              <DollarSign className="h-4 w-4 text-blue-600" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{t('history.totalRevenue')}</p>
              <p className="text-lg font-bold leading-tight">{fmt(data.summary.totalRevenue)}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-sky-500/20 from-sky-500/[0.07] to-card bg-gradient-to-br shadow-sm ring-1 ring-sky-500/10">
          <CardContent className="flex items-center gap-3 px-4 py-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/10">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{t('history.collected')}</p>
              <p className="text-lg font-bold leading-tight">{fmt(data.summary.totalPaid)}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-sky-500/20 from-sky-500/[0.07] to-card bg-gradient-to-br shadow-sm ring-1 ring-sky-500/10">
          <CardContent className="flex items-center gap-3 px-4 py-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-500/10">
              <AlertCircle className="h-4 w-4 text-red-600" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{t('history.outstanding')}</p>
              <p className="text-lg font-bold leading-tight">{fmt(data.summary.outstanding)}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters (row 1) and date range + search (row 2) */}
      <div className="flex shrink-0 flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={kindFilter || 'all'} onValueChange={handleKindChange}>
            <SelectTrigger
              className="h-9 w-[170px] shrink-0 sm:h-8"
              aria-label={t('history.kindFilter')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KIND_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {t(option.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {STATUS_TABS.map((tab) => (
            <Button
              key={tab.value}
              variant={
                statusFilter === tab.value || (tab.value === 'all' && !statusFilter)
                  ? 'default'
                  : 'outline'
              }
              size="sm"
              className="h-9 shrink-0 sm:h-8"
              onClick={() => handleStatusChange(tab.value)}
              disabled={isPending}
            >
              {t(tab.titleKey)}
              {tab.value === 'paid' && (
                <span className="ml-1 text-xs">({data.summary.paidCount})</span>
              )}
              {tab.value === 'partial' && (
                <span className="ml-1 text-xs">({data.summary.partialCount})</span>
              )}
              {tab.value === 'unpaid' && (
                <span className="ml-1 text-xs">({data.summary.unpaidCount})</span>
              )}
            </Button>
          ))}
          <Button
            variant={deliveryFilter === 'unviewed' ? 'default' : 'outline'}
            size="sm"
            className="h-9 shrink-0 sm:h-8"
            onClick={handleDeliveryToggle}
            disabled={isPending}
            title={t('history.filterUnviewedHint')}
          >
            <EyeOff className="mr-1 h-3.5 w-3.5" />
            {t('history.filterUnviewed')}
          </Button>
          <Button
            variant={completedOnly ? 'default' : 'outline'}
            size="sm"
            className="h-9 shrink-0 sm:h-8"
            onClick={handleCompletedToggle}
            disabled={isPending}
            aria-pressed={completedOnly}
            title={t('history.filterCompletedHint')}
          >
            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
            {t('history.filterCompleted')}
          </Button>
          <Button
            variant={unassignedOnly ? 'default' : 'outline'}
            size="sm"
            className="h-9 shrink-0 sm:h-8"
            onClick={handleUnassignedToggle}
            disabled={isPending}
            aria-pressed={unassignedOnly}
            title={t('history.unassigned')}
          >
            {t('history.unassigned')}
          </Button>
        </div>

        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {tDates('from')}
              </span>
              <Input
                type="date"
                value={fromValue}
                onChange={(e) => handleDateChange('from', e.target.value)}
                aria-label={tDates('from')}
                title={tDates('from')}
                className="h-9 w-[132px] text-xs sm:h-8"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground">
                {tDates('to')}
              </span>
              <Input
                type="date"
                value={toValue}
                onChange={(e) => handleDateChange('to', e.target.value)}
                aria-label={tDates('to')}
                title={tDates('to')}
                className="h-9 w-[132px] text-xs sm:h-8"
              />
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 w-[190px] justify-between px-2.5 text-xs font-normal sm:h-8"
                >
                  <span className="truncate">
                    {selectedRecipients.length === 0
                      ? t('history.includeRecipients')
                      : `${t('history.includeRecipients')} (${selectedRecipients.length})`}
                  </span>
                  <ChevronsUpDown className="ml-1 h-3.5 w-3.5 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-60 p-2" align="start">
                <p className="px-1 pb-1 text-[11px] font-medium text-muted-foreground">
                  {t('history.filterRecipient')}
                </p>
                <div className="max-h-64 space-y-0.5 overflow-y-auto">
                  {recipients.map((recipient) => {
                    const checked = selectedRecipients.includes(recipient)
                    return (
                      <label
                        key={`recipient-option-${recipient || 'none'}`}
                        className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 text-xs hover:bg-muted/60"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) =>
                            setSelectedRecipients((current) =>
                              value === true
                                ? current.includes(recipient)
                                  ? current
                                  : [...current, recipient]
                                : current.filter((item) => item !== recipient)
                            )
                          }
                        />
                        <span className="truncate">{recipientLabel(recipient)}</span>
                      </label>
                    )
                  })}
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <form
            onSubmit={(event) => {
              setSuggestionsOpen(false)
              handleSearch(event)
            }}
            className="flex w-full gap-2 lg:w-auto"
          >
            <div className="relative min-w-0 flex-1 lg:w-[300px] lg:flex-none">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={t('history.searchPlaceholder')}
              value={searchValue}
              onChange={(e) => {
                setSearchValue(e.target.value)
                setSuggestionsOpen(true)
              }}
              onFocus={() => {
                if (searchValue.trim()) setSuggestionsOpen(true)
              }}
              onBlur={() => {
                setTimeout(() => setSuggestionsOpen(false), 120)
              }}
              onKeyDown={handleSearchKeyDown}
              autoComplete="off"
              role="combobox"
              aria-expanded={suggestionsOpen && searchValue.trim().length > 0}
              aria-autocomplete="list"
              aria-controls="billing-search-suggestions"
              className="h-9 w-full pl-9"
            />
            {suggestionsOpen && searchValue.trim() && (
              <div
                id="billing-search-suggestions"
                role="listbox"
                className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg sm:right-auto sm:w-[380px]"
              >
                {suggestionsLoading && suggestions.length === 0 ? (
                  <div className="flex items-center justify-center py-3">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : suggestions.length === 0 ? (
                  <p className="px-3 py-2.5 text-xs text-muted-foreground">
                    {t('history.noRecords')}
                  </p>
                ) : (
                  suggestions.map((suggestion, index) => {
                    const vehicle = [
                      suggestion.vehicleYear,
                      suggestion.vehicleMake,
                      suggestion.vehicleModel,
                    ]
                      .filter(Boolean)
                      .join(' ')
                    const details = [
                      suggestion.customerName,
                      vehicle,
                      suggestion.vehiclePlate,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                    return (
                      <button
                        key={suggestion.id}
                        type="button"
                        role="option"
                        aria-selected={index === suggestionIndex}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setSuggestionIndex(index)}
                        onClick={() => openSuggestion(suggestion)}
                        className={cn(
                          'flex w-full items-center gap-3 px-3 py-2 text-left transition-colors',
                          index === suggestionIndex ? 'bg-muted' : 'hover:bg-muted/60'
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">
                            {suggestion.title || suggestion.invoiceNumber || '\u2014'}
                          </p>
                          {details && (
                            <p className="truncate text-[11px] text-muted-foreground">
                              {details}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          {suggestion.invoiceNumber && (
                            <p className="font-mono text-[10px] text-muted-foreground">
                              {suggestion.invoiceNumber}
                            </p>
                          )}
                          <p className="text-[10px] text-muted-foreground">
                            {formatDate(new Date(suggestion.date))}
                          </p>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            )}
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={isPending}
            aria-label={t('history.search')}
            title={t('history.search')}
            className="h-9 w-9 shrink-0 p-0 md:h-8 md:w-auto md:px-3"
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Search className="h-4 w-4 md:hidden" />
                <span className="hidden md:inline">{t('history.search')}</span>
              </>
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            aria-label={t('history.print')}
            title={t('history.print')}
            className="h-9 w-9 shrink-0 p-0 md:h-8 md:w-auto md:px-3"
          >
            <Printer className="h-4 w-4" />
            <span className="hidden md:inline">{t('history.print')}</span>
          </Button>
          </form>
        </div>
      </div>

      {/* Card list (phones + small tablets) - only this scrolls */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto md:hidden">
        {data.records.length === 0
          ? emptyState(false)
          : data.records.map((record) => {
              const balance = record.totalAmount - record.totalPaid
              return (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => handleRowClick(record)}
                  className="from-sky-500/[0.07] to-card w-full rounded-2xl border border-sky-500/20 bg-gradient-to-br p-3.5 text-left shadow-sm ring-1 ring-sky-500/10 active:bg-sky-500/[0.08]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0 flex-1 truncate font-medium">{record.title}</span>
                    <span className="shrink-0 font-semibold">{fmt(record.totalAmount)}</span>
                  </div>
                  <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                    {record.vehicle && (
                      <p className="truncate">
                        {record.vehicle.year} {record.vehicle.make} {record.vehicle.model}
                        {record.vehicle.licensePlate && ` · ${record.vehicle.licensePlate}`}
                      </p>
                    )}
                    {record.customer && <p className="truncate">{record.customer.name}</p>}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                    <Badge variant="outline" className={cn('text-[9px]', workStatusClass(record.workStatus))}>
                      {workStatusLabel(record.workStatus)}
                    </Badge>
                    {getStatusBadge(record.status)}
                    {getDeliveryBadge(record)}
                    <span className={cn('font-medium', getBalanceColor(record.status))}>
                      {t('history.columnBalance')}: {fmt(balance)}
                    </span>
                    <span className="font-mono text-muted-foreground">
                      {formatDate(new Date(record.serviceDate))}
                    </span>
                    {record.invoiceNumber && (
                      <span className="font-mono text-muted-foreground">
                        {record.invoiceNumber}
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
      </div>

      {/* Table (md and up) - only the rows scroll */}
      <div
        className="hidden min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-sky-500/20 shadow-sm ring-1 ring-sky-500/10 md:flex"
        {...tableNav.containerProps}
      >
        <Table
          containerClassName="min-h-0 flex-1 overflow-x-auto"
          className="table-fixed text-[10px] [&_th]:border-r [&_th]:border-border/50 [&_th]:px-1 [&_th:last-child]:border-r-0 [&_td]:border-r [&_td]:border-border/50 [&_td]:px-1 [&_td:last-child]:border-r-0"
        >
          <TableHeader sticky>
            <TableRow>
              <TableHead className="w-[78px]">
                <button
                  type="button"
                  className="flex items-center hover:text-foreground"
                  onClick={() => handleSort('invoiceNumber')}
                >
                  {t('history.columnInvoice')}
                  <SortIcon column="invoiceNumber" />
                </button>
              </TableHead>
              <TableHead className="w-[14%]">
                <button
                  type="button"
                  className="flex items-center hover:text-foreground"
                  onClick={() => handleSort('title')}
                >
                  {t('history.columnTitle')}
                  <SortIcon column="title" />
                </button>
              </TableHead>
              <TableHead className="w-[11%]">
                <button
                  type="button"
                  className="flex items-center hover:text-foreground"
                  onClick={() => handleSort('vehicle')}
                >
                  {t('history.columnVehicle')}
                  <SortIcon column="vehicle" />
                </button>
              </TableHead>
              <TableHead className="w-[10%]">
                <button
                  type="button"
                  className="flex items-center hover:text-foreground"
                  onClick={() => handleSort('customer')}
                >
                  {t('history.columnCustomer')}
                  <SortIcon column="customer" />
                </button>
              </TableHead>
              <TableHead className="w-[54px] px-1">
                <button
                  type="button"
                  className="flex items-center hover:text-foreground"
                  onClick={() => handleSort('date')}
                >
                  {t('history.columnDate')}
                  <SortIcon column="date" />
                </button>
              </TableHead>
              <TableHead className="w-[54px]">
                <button
                  type="button"
                  className="ml-auto flex items-center hover:text-foreground"
                  onClick={() => handleSort('total')}
                >
                  {t('history.columnTotal')}
                  <SortIcon column="total" />
                </button>
              </TableHead>
              <TableHead className="w-[56px]">
                <button
                  type="button"
                  className="flex items-center hover:text-foreground"
                  onClick={() => handleSort('delivery')}
                >
                  {t('history.columnDelivery')}
                  <SortIcon column="delivery" />
                </button>
              </TableHead>
              <TableHead className="w-[66px]">{t('history.columnWorkStatus')}</TableHead>
              <TableHead className="w-[52px] text-right">{t('history.columnPaid')}</TableHead>
              {visibleRecipients.map((recipient) => (
                <TableHead
                  key={`recipient-${recipient || 'none'}`}
                  className="w-[50px] text-right"
                  title={t('history.columnReceivedBy')}
                >
                  {recipientLabel(recipient)}
                </TableHead>
              ))}
              <TableHead className="w-[112px] text-right">{t('history.columnBalance')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.records.length === 0 ? (
              <TableRow>
                <TableCell colSpan={10 + visibleRecipients.length} className="p-0">
                  {emptyState(true)}
                </TableCell>
              </TableRow>
            ) : (
              data.records.map((record) => {
                const balance = record.totalAmount - record.totalPaid
                return (
                  <TableRow
                    key={record.id}
                    className="cursor-pointer hover:bg-muted/50"
                    {...interactiveRow(() => handleRowClick(record))}
                  >
                    <TableCell className="truncate font-medium">
                      {record.invoiceNumber || '\u2014'}
                    </TableCell>
                    <TableCell className="truncate">{record.title}</TableCell>
                    <TableCell className="truncate">
                      {record.vehicle ? (
                        <TableCellLink href={`/vehicles/${record.vehicle.id}`}>
                          {record.vehicle.year} {record.vehicle.make} {record.vehicle.model}
                        </TableCellLink>
                      ) : (
                        '\u2014'
                      )}
                    </TableCell>
                    <TableCell className="truncate">
                      {record.customer ? (
                        <TableCellLink href={`/customers/${record.customer.id}`}>
                          {record.customer.name}
                        </TableCellLink>
                      ) : (
                        '\u2014'
                      )}
                    </TableCell>
                    <TableCell className="px-1 text-[8px]">
                      {formatDate(new Date(record.serviceDate))}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {fmtCompact(record.totalAmount)}
                    </TableCell>
                    <TableCell>{getDeliveryBadge(record)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={cn('text-[9px]', workStatusClass(record.workStatus))}>
                        {workStatusLabel(record.workStatus)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {fmtCompact(record.totalPaid)}
                    </TableCell>
                    {visibleRecipients.map((recipient) => {
                      const amount = record.recipientPayments?.[recipient] ?? 0
                      return (
                        <TableCell
                          key={`${record.id}-${recipient || 'none'}`}
                          className="text-right tabular-nums text-muted-foreground"
                        >
                          {amount > 0 ? fmtCompact(amount) : ''}
                        </TableCell>
                      )
                    })}
                    <TableCell
                      className={cn(
                        'whitespace-nowrap text-right font-medium',
                        getBalanceColor(record.status)
                      )}
                    >
                      {fmtCompact(balance)}
                      <span className="ml-2 inline-block">{getStatusBadge(record.status)}</span>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {data.totalPages > 0 && (
        <DataTablePagination
          page={data.page}
          pageSize={data.pageSize}
          total={data.total}
          totalPages={data.totalPages}
          onNavigate={handleNavigate}
        />
      )}

      {/* Loading overlay */}
      {isPending && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/50">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      )}
    </div>
  )
}
