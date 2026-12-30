'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DateInput } from '@/components/ui/date-input'
import { Label } from '@/components/ui/label'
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
import { useFormatDate } from '@/lib/use-format-date'
import type { PeopleCashReport } from '@/features/reports/Schema/reportTypes'

export function ReportsPeopleTab({
  data,
  currencyCode,
  fromDate,
  toDate,
  loading = false,
  onApplyRange,
}: {
  data: PeopleCashReport
  currencyCode: string
  fromDate: string
  toDate: string
  loading?: boolean
  onApplyRange: (from: string, to: string) => void
}) {
  const t = useTranslations('reports.people')
  const tSalaries = useTranslations('common.salaries')
  const formatCurrency = useFormatCurrency()
  const { formatDate } = useFormatDate()
  const [selectedPerson, setSelectedPerson] = useState('all')
  const [from, setFrom] = useState(fromDate)
  const [to, setTo] = useState(toDate)

  useEffect(() => {
    setFrom(fromDate)
    setTo(toDate)
  }, [fromDate, toDate])
  const fmt = (value: number) => formatCurrency(value, currencyCode)
  const personKey = (name: string) => name || '__unassigned__'
  const personLabel = (name: string) => name || t('unassigned')
  const people =
    selectedPerson === 'all'
      ? data.people
      : data.people.filter((person) => personKey(person.name) === selectedPerson)
  const transactions =
    selectedPerson === 'all'
      ? data.transactions
      : data.transactions.filter((tx) => personKey(tx.person) === selectedPerson)
  const totals =
    selectedPerson === 'all'
      ? data.totals
      : people.reduce(
          (sum, person) => ({
            received: sum.received + person.received,
            spentOperating: sum.spentOperating + person.spentOperating,
            spentInventory: sum.spentInventory + person.spentInventory,
            spentTotal: sum.spentTotal + person.spentTotal,
            net: sum.net + person.net,
          }),
          { received: 0, spentOperating: 0, spentInventory: 0, spentTotal: 0, net: 0 }
        )
  const typeLabel = (type: string) =>
    type === 'payment'
      ? t('typePayment')
      : type === 'inventory'
        ? t('typeInventory')
        : t('typeOperating')

  return (
    <div className="space-y-4">
      <div className="bg-card flex flex-wrap items-end gap-3 rounded-xl border p-3 shadow-sm">
        <div className="space-y-1">
          <Label htmlFor="people-from">{tSalaries('fromDate')}</Label>
          <DateInput
            id="people-from"
            name="peopleFrom"
            value={from}
            onChange={setFrom}
            className="h-9 w-[150px]"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="people-to">{tSalaries('toDate')}</Label>
          <DateInput
            id="people-to"
            name="peopleTo"
            value={to}
            onChange={setTo}
            className="h-9 w-[150px]"
          />
        </div>
        <Button
          size="sm"
          className="h-9"
          onClick={() => onApplyRange(from, to)}
          disabled={loading || !from || !to || from > to}
        >
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : null}
          {tSalaries('apply')}
        </Button>
        <div className="min-w-[200px] flex-1 space-y-1 sm:ml-auto sm:max-w-[240px]">
          <Label>{t('person')}</Label>
          <Select value={selectedPerson} onValueChange={setSelectedPerson}>
            <SelectTrigger className="h-9 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allPeople')}</SelectItem>
              {data.people.map((person) => (
                <SelectItem key={personKey(person.name)} value={personKey(person.name)}>
                  {personLabel(person.name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              {t('received')}
            </p>
            <p className="mt-1 text-lg font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
              {fmt(totals.received)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              {t('spentTotal')}
            </p>
            <p className="mt-1 text-lg font-bold text-rose-600 tabular-nums dark:text-rose-400">
              {fmt(totals.spentTotal)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4 py-3">
            <p className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
              {t('net')}
            </p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                totals.net >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {fmt(totals.net)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="overflow-hidden rounded-lg border">
        <Table className="text-xs">
          <TableHeader className="bg-muted/40">
            <TableRow>
              <TableHead className="px-3 py-2">{t('person')}</TableHead>
              <TableHead className="px-3 py-2 text-right">{t('received')}</TableHead>
              <TableHead className="px-3 py-2 text-right">{t('spentOperating')}</TableHead>
              <TableHead className="px-3 py-2 text-right">{t('spentInventory')}</TableHead>
              <TableHead className="px-3 py-2 text-right">{t('spentTotal')}</TableHead>
              <TableHead className="px-3 py-2 text-right">{t('net')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.people.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                  {t('empty')}
                </TableCell>
              </TableRow>
            ) : (
              people.map((person) => (
                <TableRow key={person.name || 'unassigned'} className="border-t">
                  <TableCell className="px-3 py-2 font-medium">
                    {personLabel(person.name)}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {fmt(person.received)}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {fmt(person.spentOperating)}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {fmt(person.spentInventory)}
                  </TableCell>
                  <TableCell className="px-3 py-2 text-right tabular-nums">
                    {fmt(person.spentTotal)}
                  </TableCell>
                  <TableCell
                    className={`px-3 py-2 text-right font-semibold tabular-nums ${
                      person.net >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {fmt(person.net)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
          <tfoot>
            <TableRow className="border-t-2 bg-muted/40 font-semibold">
              <TableCell className="px-3 py-2">{t('transactions')}</TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums">
                {fmt(totals.received)}
              </TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums">
                {fmt(totals.spentOperating)}
              </TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums">
                {fmt(totals.spentInventory)}
              </TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums">
                {fmt(totals.spentTotal)}
              </TableCell>
              <TableCell className="px-3 py-2 text-right tabular-nums">
                {fmt(totals.net)}
              </TableCell>
            </TableRow>
          </tfoot>
        </Table>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">{t('transactions')}</h3>
        <div className="overflow-hidden rounded-lg border">
          <Table className="text-xs">
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="px-3 py-2">{t('date')}</TableHead>
                <TableHead className="px-3 py-2">{t('person')}</TableHead>
                <TableHead className="px-3 py-2">{t('type')}</TableHead>
                <TableHead className="px-3 py-2">{t('detail')}</TableHead>
                <TableHead className="px-3 py-2 text-right">{t('amount')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                    {t('empty')}
                  </TableCell>
                </TableRow>
              ) : (
                transactions.map((tx) => (
                  <TableRow key={tx.id} className="border-t">
                    <TableCell className="px-3 py-2 whitespace-nowrap">
                      {formatDate(tx.date)}
                    </TableCell>
                    <TableCell className="px-3 py-2">{personLabel(tx.person)}</TableCell>
                    <TableCell className="px-3 py-2 whitespace-nowrap">
                      {typeLabel(tx.type)}
                    </TableCell>
                    <TableCell className="max-w-[260px] truncate px-3 py-2">
                      {tx.description}
                    </TableCell>
                    <TableCell
                      className={`px-3 py-2 text-right font-medium tabular-nums ${
                        tx.type === 'payment'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {fmt(tx.amount)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}
