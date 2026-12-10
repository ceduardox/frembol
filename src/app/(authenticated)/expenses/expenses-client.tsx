'use client'

import { type FormEvent, useState, useTransition } from 'react'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { AppCard } from '@/components/app-card'
import { useConfirm } from '@/components/confirm-dialog'
import { useFormatCurrency } from '@/components/currency-settings-context'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  createExpense,
  deleteExpense,
  getExpenses,
  updateExpense,
} from '@/features/expenses/Actions/expenseActions'
import {
  expenseCategories,
  type ExpenseCategory,
} from '@/features/expenses/Schema/expenseSchema'
import { useFormatDate } from '@/lib/use-format-date'

type ExpenseRow = {
  id: string
  category: string
  description: string | null
  amount: number
  date: string
  paymentMethod: string | null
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
  const [isPending, startTransition] = useTransition()

  const [expenses, setExpenses] = useState(initialData.expenses)
  const [total, setTotal] = useState(initialData.total)
  const [from, setFrom] = useState(initialFrom)
  const [to, setTo] = useState(initialTo)

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<ExpenseRow | null>(null)
  const [category, setCategory] = useState<ExpenseCategory>('other')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayKey())
  const [paymentMethod, setPaymentMethod] = useState('')

  const resetForm = () => {
    setEditing(null)
    setCategory('other')
    setDescription('')
    setAmount('')
    setDate(todayKey())
    setPaymentMethod('')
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

  const openCreate = () => {
    resetForm()
    setOpen(true)
  }

  const openEdit = (expense: ExpenseRow) => {
    setEditing(expense)
    setCategory((expense.category as ExpenseCategory) || 'other')
    setDescription(expense.description ?? '')
    setAmount(String(expense.amount))
    setDate(expense.date.slice(0, 10))
    setPaymentMethod(expense.paymentMethod ?? '')
    setOpen(true)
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
          })
        : await createExpense({
            category,
            description,
            amount: value,
            date,
            paymentMethod,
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
          onClick={() => startTransition(() => loadRange(from, to))}
          disabled={isPending}
        >
          {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {t('filter')}
        </Button>
      </div>

      <AppCard
        icon={Plus}
        title={t('title')}
        description={t('description')}
        badge={expenses.length || undefined}
        action={
          <Button onClick={openCreate} disabled={isPending}>
            <Plus className="mr-2 h-4 w-4" />
            {t('add')}
          </Button>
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
          <div className="divide-y">
            {expenses.map((expense) => (
              <div key={expense.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {expense.description || t(`categories.${expense.category}`)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(expense.date)} · {t(`categories.${expense.category}`)}
                    {expense.paymentMethod ? ` · ${expense.paymentMethod}` : ''}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">{formatCurrency(expense.amount)}</span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openEdit(expense)}
                    disabled={isPending}
                    aria-label={tc('buttons.edit')}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(expense)}
                    disabled={isPending}
                    aria-label={tc('buttons.delete')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </AppCard>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{editing ? t('edit') : t('add')}</DialogTitle>
            </DialogHeader>

            <div className="space-y-2">
              <Label>{t('category')}</Label>
              <Select
                value={category}
                onValueChange={(value) => setCategory(value as ExpenseCategory)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {expenseCategories.map((value) => (
                    <SelectItem key={value} value={value}>
                      {t(`categories.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              <Label htmlFor="expense-method">{t('paymentMethod')}</Label>
              <Input
                id="expense-method"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                placeholder={t('paymentMethodPlaceholder')}
              />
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
