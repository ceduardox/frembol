'use client'

import { type FormEvent, useMemo, useRef, useState, useTransition } from 'react'
import {
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  List,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { AppCard } from '@/components/app-card'
import { useConfirm } from '@/components/confirm-dialog'
import { useFormatCurrency } from '@/components/currency-settings-context'
import { useDateSettings } from '@/components/date-settings-context'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  createExpense,
  deleteExpense,
  getExpenses,
  updateExpense,
} from '@/features/expenses/Actions/expenseActions'
import { ExpenseCategoryCombobox } from '@/features/expenses/Components/ExpenseCategoryCombobox'
import { ExpensePaymentMethodCombobox } from '@/features/expenses/Components/ExpensePaymentMethodCombobox'
import { expenseCategories } from '@/features/expenses/Schema/expenseSchema'
import { useFormatDate } from '@/lib/use-format-date'
import { cn } from '@/lib/utils'
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format as formatDateFns,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns'

type ExpenseRow = {
  id: string
  category: string
  description: string | null
  amount: number
  date: string
  paymentMethod: string | null
  spentBy: string | null
  receiptUrl: string | null
}

type ExpensesData = {
  expenses: ExpenseRow[]
  total: number
}

function todayKey() {
  return new Date().toISOString().slice(0, 10)
}

export function ExpensesClient({
  initialData,
  initialFrom,
  initialTo,
}: {
  initialData: ExpensesData
  initialFrom: string
  initialTo: string
}) {
  const t = useTranslations('expenses')
  const tc = useTranslations('common')
  const confirm = useConfirm()
  const formatCurrency = useFormatCurrency()
  const { formatDate } = useFormatDate()
  const { weekStartDay } = useDateSettings()
  const locale = useLocale()
  const categoryLabel = (value: string) =>
    (expenseCategories as readonly string[]).includes(value)
      ? t(`categories.${value}`)
      : value
  const paymentMethodLabel = (value: string) =>
    (['cash', 'transfer', 'card', 'qr', 'other'] as readonly string[]).includes(value)
      ? t(`paymentMethods.${value}`)
      : value
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(`${initialFrom}T12:00:00`))
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [pdfLoading, setPdfLoading] = useState(false)

  const [expenses, setExpenses] = useState(initialData.expenses)
  const [total, setTotal] = useState(initialData.total)
  const [from, setFrom] = useState(initialFrom)
  const [to, setTo] = useState(initialTo)

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ExpenseRow | null>(null)
  const [category, setCategory] = useState('other')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayKey())
  const [paymentMethod, setPaymentMethod] = useState('')
  const [spentBy, setSpentBy] = useState('')
  const [receiptUrl, setReceiptUrl] = useState('')
  const [uploadingReceipt, setUploadingReceipt] = useState(false)
  const receiptFileRef = useRef<HTMLInputElement>(null)
  const receiptCameraRef = useRef<HTMLInputElement>(null)

  const resetForm = () => {
    setEditing(null)
    setCategory('other')
    setDescription('')
    setAmount('')
    setDate(todayKey())
    setPaymentMethod('')
    setSpentBy('')
    setReceiptUrl('')
  }

  const loadRange = async (rangeFrom: string, rangeTo: string) => {
    const result = await getExpenses({ from: rangeFrom, to: rangeTo })
    if (result.success && result.data) {
      setExpenses(result.data.expenses)
      setTotal(result.data.total)
    } else {
      toast.error(result.error ?? t('failed'))
    }
  }

  const expensesByDay = useMemo(() => {
    const map = new Map<string, ExpenseRow[]>()
    for (const expense of expenses) {
      const key = expense.date.slice(0, 10)
      const current = map.get(key)
      if (current) current.push(expense)
      else map.set(key, [expense])
    }
    return map
  }, [expenses])

  const weekStartsOn = weekStartDay as 0 | 1 | 2 | 3 | 4 | 5 | 6
  const calendarDays = useMemo(
    () =>
      eachDayOfInterval({
        start: startOfWeek(startOfMonth(calendarMonth), { weekStartsOn }),
        end: endOfWeek(endOfMonth(calendarMonth), { weekStartsOn }),
      }),
    [calendarMonth, weekStartsOn]
  )
  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
  }).format(calendarMonth)
  const weekdayLabels = calendarDays.slice(0, 7).map((day) =>
    new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(day).toUpperCase()
  )
  const selectedExpenses = selectedDay ? expensesByDay.get(selectedDay) ?? [] : []
  const selectedTotal = selectedExpenses.reduce((sum, expense) => sum + expense.amount, 0)

  const applyFilters = () => {
    const nextMonth = new Date(`${from}T12:00:00`)
    if (!Number.isNaN(nextMonth.getTime())) setCalendarMonth(nextMonth)
    setSelectedDay(null)
    startTransition(() => {
      void loadRange(from, to)
    })
  }

  const changeMonth = (offset: number) => {
    const next = addMonths(calendarMonth, offset)
    const rangeFrom = formatDateFns(startOfMonth(next), 'yyyy-MM-dd')
    const rangeTo = formatDateFns(endOfMonth(next), 'yyyy-MM-dd')
    setCalendarMonth(next)
    setSelectedDay(null)
    setFrom(rangeFrom)
    setTo(rangeTo)
    startTransition(() => {
      void loadRange(rangeFrom, rangeTo)
    })
  }
  const openCreate = () => {
    resetForm()
    setOpen(true)
  }

  const openPdf = async () => {
    if (pdfLoading) return
    setPdfLoading(true)
    try {
      const response = await fetch(
        `/api/protected/reports/expenses-pdf?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
      )
      if (!response.ok) throw new Error('failed')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const tab = window.open(url, '_blank')
      if (!tab) {
        const link = document.createElement('a')
        link.href = url
        link.download = `gastos-${from}-${to}.pdf`
        link.click()
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      toast.error(t('failed'))
    } finally {
      setPdfLoading(false)
    }
  }

  const openEdit = (expense: ExpenseRow) => {
    setEditing(expense)
    setCategory(expense.category || 'other')
    setDescription(expense.description ?? '')
    setAmount(String(expense.amount))
    setDate(expense.date.slice(0, 10))
    setPaymentMethod(expense.paymentMethod ?? '')
    setSpentBy(expense.spentBy ?? '')
    setReceiptUrl(expense.receiptUrl ?? '')
    setOpen(true)
  }

  const uploadReceipt = async (file: File) => {
    setUploadingReceipt(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const response = await fetch('/api/protected/upload/service-files', {
        method: 'POST',
        body,
      })
      if (!response.ok) {
        const error = await response.json().catch(() => null)
        toast.error(error?.error || t('receiptUploadFailed'))
        return
      }
      const data = (await response.json()) as { url: string }
      setReceiptUrl(data.url)
    } catch {
      toast.error(t('receiptUploadFailed'))
    } finally {
      setUploadingReceipt(false)
    }
  }

  const handleReceiptFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await uploadReceipt(file)
  }
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      toast.error(t('invalidAmount'))
      return
    }

    startTransition(async () => {
      const result = editing
        ? await updateExpense({
            id: editing.id,
            category,
            description,
            amount: value,
            date,
            paymentMethod,
            spentBy,
            receiptUrl,
          })
        : await createExpense({
            category,
            description,
            amount: value,
            date,
            paymentMethod,
            spentBy,
            receiptUrl,
          })

      if (!result.success) {
        toast.error(result.error ?? t('failed'))
        return
      }

      toast.success(t('saved'))
      setOpen(false)
      resetForm()
      await loadRange(from, to)
    })
  }

  const handleDelete = async (expense: ExpenseRow) => {
    const ok = await confirm({
      title: t('deleteTitle'),
      description: t('deleteConfirm'),
      confirmLabel: tc('buttons.delete'),
      destructive: true,
    })
    if (!ok) return

    startTransition(async () => {
      const result = await deleteExpense(expense.id)
      if (!result.success) {
        toast.error(result.error ?? t('failed'))
        return
      }
      toast.success(t('deleted'))
      await loadRange(from, to)
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="expense-from">{t('from')}</Label>
          <Input
            id="expense-from"
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="h-9"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="expense-to">{t('to')}</Label>
          <Input
            id="expense-to"
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="h-9"
          />
        </div>
        <Button
          variant="outline"
          onClick={applyFilters}
          disabled={isPending}
        >
          {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {t('filter')}
        </Button>
        <div className="ml-auto flex rounded-md border p-0.5">
          <Button
            type="button"
            variant={view === 'list' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-8 gap-1.5"
            onClick={() => setView('list')}
          >
            <List className="h-3.5 w-3.5" />
            {t('listView')}
          </Button>
          <Button
            type="button"
            variant={view === 'calendar' ? 'secondary' : 'ghost'}
            size="sm"
            className="h-8 gap-1.5"
            onClick={() => setView('calendar')}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            {t('calendarView')}
          </Button>
        </div>
      </div>

      <AppCard
        className={view === 'list' ? undefined : 'hidden'}
        icon={Plus}
        title={t('title')}
        description={t('description')}
        badge={expenses.length || undefined}
        action={
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={openPdf} disabled={pdfLoading}>
              {pdfLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              PDF
            </Button>
            <Button onClick={openCreate} disabled={isPending}>
              <Plus className="mr-2 h-4 w-4" />
              {t('add')}
            </Button>
          </div>
        }
        contentClassName="p-0"
      >
        <div className="flex items-center justify-between border-b px-5 py-3">
          <span className="text-sm text-muted-foreground">{t('total')}</span>
          <span className="text-lg font-semibold tabular-nums">{formatCurrency(total)}</span>
        </div>

        {expenses.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <Table className="text-xs">
            <TableHeader sticky>
              <TableRow>
                <TableHead className="w-[110px]">{t('date')}</TableHead>
                <TableHead className="w-[140px]">{t('category')}</TableHead>
                <TableHead>{t('descriptionLabel')}</TableHead>
                <TableHead className="w-[130px]">{t('paymentMethod')}</TableHead>
                <TableHead className="w-[140px]">{t('spentBy')}</TableHead>
                <TableHead className="w-[80px]">{t('receipt')}</TableHead>
                <TableHead className="w-[110px] text-right">{t('amount')}</TableHead>
                <TableHead className="w-[88px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell className="font-mono text-[10px] text-muted-foreground">
                    {formatDate(expense.date)}
                  </TableCell>
                  <TableCell>{categoryLabel(expense.category)}</TableCell>
                  <TableCell className="truncate font-medium">
                    {expense.description || '-'}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {expense.paymentMethod
                      ? paymentMethodLabel(expense.paymentMethod)
                      : '-'}
                  </TableCell>
                  <TableCell className="truncate">{expense.spentBy || '-'}</TableCell>
                  <TableCell>
                    {expense.receiptUrl ? (
                      <a
                        href={expense.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-muted-foreground hover:text-foreground inline-flex"
                        title={t('viewReceipt')}
                      >
                        <FileText className="h-4 w-4" />
                      </a>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatCurrency(expense.amount)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openEdit(expense)}
                        disabled={isPending}
                        aria-label={tc('buttons.edit')}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive h-8 w-8"
                        onClick={() => handleDelete(expense)}
                        disabled={isPending}
                        aria-label={tc('buttons.delete')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </AppCard>

      <AppCard
        className={view === 'calendar' ? undefined : 'hidden'}
        icon={CalendarDays}
        title={t('calendarView')}
        description={t('calendarDescription')}
        action={
          <Button onClick={openCreate} disabled={isPending}>
            <Plus className="mr-2 h-4 w-4" />
            {t('add')}
          </Button>
        }
        contentClassName="p-4"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => changeMonth(-1)}
              disabled={isPending}
              aria-label={t('previousMonth')}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="text-center">
              <p className="text-base font-semibold first-letter:uppercase">{monthLabel}</p>
              <p className="text-muted-foreground text-xs">
                {t('monthTotal')}: {formatCurrency(total)}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => changeMonth(1)}
              disabled={isPending}
              aria-label={t('nextMonth')}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {weekdayLabels.map((label, index) => (
              <div
                key={`${label}-${index}`}
                className="text-muted-foreground py-1 text-center text-[10px] font-semibold uppercase"
              >
                {label}
              </div>
            ))}
            {calendarDays.map((day) => {
              const dayKey = formatDateFns(day, 'yyyy-MM-dd')
              const dayExpenses = expensesByDay.get(dayKey) ?? []
              const dayTotal = dayExpenses.reduce((sum, expense) => sum + expense.amount, 0)
              const inMonth = isSameMonth(day, calendarMonth)
              const selected = selectedDay === dayKey
              return (
                <button
                  key={dayKey}
                  type="button"
                  onClick={() => setSelectedDay(selected ? null : dayKey)}
                  className={cn(
                    'hover:border-primary/50 min-h-16 rounded-lg border p-1.5 text-left transition-colors',
                    !inMonth && 'opacity-35',
                    isToday(day) && !selected && 'border-primary/50',
                    selected && 'border-primary bg-primary/10'
                  )}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-xs font-medium">{formatDateFns(day, 'd')}</span>
                    {dayExpenses.length > 0 && (
                      <span className="bg-primary/15 text-primary rounded px-1 text-[10px] font-semibold">
                        {dayExpenses.length}
                      </span>
                    )}
                  </div>
                  {dayExpenses.length > 0 && (
                    <p className="mt-1 truncate text-[10px] font-semibold tabular-nums">
                      {formatCurrency(dayTotal)}
                    </p>
                  )}
                </button>
              )
            })}
          </div>

          {selectedDay && (
            <div className="space-y-2 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  {t('dayExpenses', {
                    date: formatDate(new Date(`${selectedDay}T12:00:00`)),
                  })}
                </h3>
                <span className="text-sm font-semibold tabular-nums">
                  {formatCurrency(selectedTotal)}
                </span>
              </div>
              {selectedExpenses.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t('noExpensesDay')}</p>
              ) : (
                <div className="divide-y rounded-lg border">
                  {selectedExpenses.map((expense) => (
                    <div
                      key={expense.id}
                      className="flex flex-wrap items-center gap-2 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {expense.description || categoryLabel(expense.category)}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {categoryLabel(expense.category)}
                          {expense.paymentMethod
                            ? ` · ${paymentMethodLabel(expense.paymentMethod)}`
                            : ''}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(expense.amount)}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openEdit(expense)}
                        disabled={isPending}
                        aria-label={tc('buttons.edit')}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-destructive h-8 w-8"
                        onClick={() => handleDelete(expense)}
                        disabled={isPending}
                        aria-label={tc('buttons.delete')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </AppCard>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editing ? t('edit') : t('add')}</DialogTitle>
            </DialogHeader>

            <div className="space-y-2">
              <Label>{t('category')}</Label>
              <ExpenseCategoryCombobox
                value={category}
                customCategories={expenses.map((expense) => expense.category)}
                onChange={setCategory}
                placeholder={t('category')}
                disabled={isPending}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="expense-description">{t('descriptionLabel')}</Label>
              <Input
                id="expense-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={t('descriptionPlaceholder')}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="expense-amount">{t('amount')}</Label>
                <Input
                  id="expense-amount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="expense-date">{t('date')}</Label>
                <Input
                  id="expense-date"
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t('paymentMethod')}</Label>
              <ExpensePaymentMethodCombobox
                value={paymentMethod}
                customMethods={expenses.map((expense) => expense.paymentMethod ?? '')}
                onChange={setPaymentMethod}
                placeholder={t('paymentMethodPlaceholder')}
                disabled={isPending}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="expense-spent-by">{t('spentBy')}</Label>
              <Input
                id="expense-spent-by"
                value={spentBy}
                onChange={(event) => setSpentBy(event.target.value)}
                placeholder={t('spentByPlaceholder')}
                maxLength={120}
              />
            </div>

            <div className="space-y-2">
              <Label>{t('receipt')}</Label>
              <input
                ref={receiptFileRef}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={handleReceiptFile}
              />
              <input
                ref={receiptCameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleReceiptFile}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  disabled={uploadingReceipt}
                  onClick={() => receiptFileRef.current?.click()}
                >
                  {uploadingReceipt ? (
                    <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="mr-1 h-3.5 w-3.5" />
                  )}
                  {t('uploadFile')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  disabled={uploadingReceipt}
                  onClick={() => receiptCameraRef.current?.click()}
                >
                  <Camera className="mr-1 h-3.5 w-3.5" />
                  {t('takePhoto')}
                </Button>
                {receiptUrl && (
                  <>
                    <a
                      href={receiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      {t('viewReceipt')}
                    </a>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive h-8"
                      onClick={() => setReceiptUrl('')}
                    >
                      <X className="mr-1 h-3.5 w-3.5" />
                      {t('removeReceipt')}
                    </Button>
                  </>
                )}
              </div>
              <p className="text-muted-foreground text-[11px]">{t('receiptHint')}</p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={isPending}
              >
                {tc('buttons.cancel')}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {tc('buttons.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}













