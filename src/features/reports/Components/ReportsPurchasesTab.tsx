'use client'

import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { useTranslations } from 'next-intl'
import { ExternalLink, Paperclip, Search, ShoppingCart, Store, Warehouse } from 'lucide-react'
import { AppCard } from '@/components/app-card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useFormatCurrency } from '@/components/currency-settings-context'
import { formatQuantity } from '@/lib/format-quantity'
import type { PartPurchasesReport } from '@/features/reports/Schema/reportTypes'

type ReceiptFilter = 'all' | 'with' | 'without'

export function ReportsPurchasesTab({
  data,
  currencyCode,
}: {
  data: PartPurchasesReport
  currencyCode: string
}) {
  const t = useTranslations('reports.purchases')
  const formatCurrency = useFormatCurrency()
  const [query, setQuery] = useState('')
  const [receiptFilter, setReceiptFilter] = useState<ReceiptFilter>('all')

  const money = (value: number) => formatCurrency(value, currencyCode)

  const rows = useMemo(() => {
    const search = query.trim().toLowerCase()
    return data.rows.filter((row) => {
      if (receiptFilter === 'with' && !row.receiptUrl) return false
      if (receiptFilter === 'without' && row.receiptUrl) return false
      if (!search) return true
      return [
        row.orderNumber,
        row.customer,
        row.company,
        row.vehicle,
        row.plate,
        row.partName,
        row.partNumber,
        row.category,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(search)
    })
  }, [data.rows, query, receiptFilter])

  const totalCost = rows.reduce((sum, row) => sum + row.totalCost, 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard label={t('summary.lines')} value={String(data.totals.lines)} />
        <SummaryCard
          label={t('summary.withReceipt')}
          value={String(data.totals.withReceipt)}
          tone="sky"
        />
        <SummaryCard label={t('summary.units')} value={formatQuantity(data.totals.units)} />
        <SummaryCard label={t('summary.cost')} value={money(data.totals.cost)} tone="amber" />
      </div>

      <AppCard
        icon={ShoppingCart}
        title={t('title')}
        badge={rows.length || undefined}
        description={t('description')}
        contentClassName="p-0"
        subheader={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <Search className="text-muted-foreground pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('searchPlaceholder')}
                className="h-9 pl-9 text-sm"
              />
            </div>
            <Select
              value={receiptFilter}
              onValueChange={(value) => setReceiptFilter(value as ReceiptFilter)}
            >
              <SelectTrigger className="h-9 w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t('filters.all')}</SelectItem>
                <SelectItem value="with">{t('filters.withReceipt')}</SelectItem>
                <SelectItem value="without">{t('filters.withoutReceipt')}</SelectItem>
              </SelectContent>
            </Select>
            <span className="text-muted-foreground text-xs sm:ml-auto">
              {t('filteredTotal', { total: money(totalCost) })}
            </span>
          </div>
        }
      >
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <ShoppingCart className="text-muted-foreground/40 mb-3 h-10 w-10" />
            <p className="font-medium">{t('empty')}</p>
            <p className="text-muted-foreground mt-1 text-sm">{t('emptyHint')}</p>
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <Table containerClassName="max-h-[65vh]" className="table-fixed">
                <TableHeader sticky>
                  <TableRow>
                    <TableHead className="w-[9%] pl-5">{t('tableHeaders.date')}</TableHead>
                    <TableHead className="w-[8%]">{t('tableHeaders.order')}</TableHead>
                    <TableHead className="w-[17%]">{t('tableHeaders.customer')}</TableHead>
                    <TableHead className="w-[25%]">{t('tableHeaders.part')}</TableHead>
                    <TableHead className="w-[6%] text-right">
                      {t('tableHeaders.quantity')}
                    </TableHead>
                    <TableHead className="w-[8%] text-right">
                      {t('tableHeaders.unitCost')}
                    </TableHead>
                    <TableHead className="w-[8%] text-right">
                      {t('tableHeaders.totalCost')}
                    </TableHead>
                    <TableHead className="w-[11%]">{t('tableHeaders.receipt')}</TableHead>
                    <TableHead className="w-[8%] pr-5">{t('tableHeaders.source')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="pl-5 text-xs tabular-nums">
                        {format(new Date(row.date), 'dd/MM/yyyy')}
                      </TableCell>
                      <TableCell className="font-mono text-xs">{row.orderNumber}</TableCell>
                      <TableCell>
                        <div className="max-w-full truncate text-sm">{row.customer || '—'}</div>
                        <div className="text-muted-foreground max-w-full truncate text-[11px]">
                          {row.vehicle || row.company || '—'}
                          {row.plate ? ` · ${row.plate}` : ''}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="max-w-full truncate text-sm">{row.partName}</div>
                        <div className="text-muted-foreground max-w-full truncate text-[11px]">
                          {[row.partNumber, row.category].filter(Boolean).join(' · ') || '—'}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatQuantity(row.quantity)}
                        {row.unit ? ` ${row.unit}` : ''}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {money(row.unitCost)}
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {money(row.totalCost)}
                      </TableCell>
                      <TableCell>
                        <ReceiptCell url={row.receiptUrl} />
                      </TableCell>
                      <TableCell className="pr-5">
                        <SourceBadge source={row.source} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y md:hidden">
              {rows.map((row) => (
                <div key={row.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{row.partName}</p>
                      <p className="text-muted-foreground truncate text-[11px]">
                        {[row.partNumber, row.category].filter(Boolean).join(' · ') || '—'}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {money(row.totalCost)}
                    </span>
                  </div>
                  <div className="text-muted-foreground grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                    <span>
                      {t('tableHeaders.order')}: {row.orderNumber}
                    </span>
                    <span className="text-right">{format(new Date(row.date), 'dd/MM/yyyy')}</span>
                    <span className="col-span-2 truncate">
                      {t('tableHeaders.customer')}: {row.customer || '—'}
                    </span>
                    <span className="col-span-2 truncate">
                      {row.vehicle || '—'}
                      {row.plate ? ` · ${row.plate}` : ''}
                    </span>
                    <span>
                      {formatQuantity(row.quantity)}
                      {row.unit ? ` ${row.unit}` : ''} × {money(row.unitCost)}
                    </span>
                    <span className="flex justify-end">
                      <ReceiptCell url={row.receiptUrl} />
                    </span>
                  </div>
                  <div className="flex justify-end">
                    <SourceBadge source={row.source} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </AppCard>
    </div>
  )
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'sky' | 'amber'
}) {
  return (
    <div className="bg-card rounded-lg border p-3">
      <p className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">
        {label}
      </p>
      <p
        className={
          tone === 'sky'
            ? 'mt-1 text-lg font-semibold tabular-nums text-sky-600 dark:text-sky-400'
            : tone === 'amber'
              ? 'mt-1 text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400'
              : 'mt-1 text-lg font-semibold tabular-nums'
        }
      >
        {value}
      </p>
    </div>
  )
}

function ReceiptCell({ url }: { url: string | null }) {
  const t = useTranslations('reports.purchases')
  if (!url) {
    return <span className="text-muted-foreground text-xs">{t('noReceipt')}</span>
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
      title={t('viewReceipt')}
    >
      <Paperclip className="h-3.5 w-3.5" />
      {t('viewReceipt')}
      <ExternalLink className="h-3 w-3" />
    </a>
  )
}

function SourceBadge({ source }: { source: 'inventory' | 'external' }) {
  const t = useTranslations('reports.purchases.sources')
  return (
    <Badge
      variant="outline"
      className={
        source === 'inventory'
          ? 'gap-1 whitespace-nowrap border-sky-500/30 bg-sky-500/5 px-1.5 py-0 text-[10px] text-sky-700 dark:text-sky-300'
          : 'gap-1 whitespace-nowrap border-amber-500/30 bg-amber-500/5 px-1.5 py-0 text-[10px] text-amber-700 dark:text-amber-300'
      }
    >
      {source === 'inventory' ? <Warehouse className="h-3 w-3" /> : <Store className="h-3 w-3" />}
      {source === 'inventory' ? t('inventory') : t('external')}
    </Badge>
  )
}
