'use client'

import { useEffect, useMemo, useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { useConfirm } from '@/components/confirm-dialog'
import { useFormatCurrency } from '@/components/currency-settings-context'
import { Badge } from '@/components/ui/badge'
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
import { ExpensePersonCombobox } from './ExpensePersonCombobox'
import { ExpensePaymentMethodCombobox } from './ExpensePaymentMethodCombobox'
import {
  addPurchasePayment,
  voidPurchasePayment,
} from '@/features/expenses/Actions/purchaseActions'
import type { PurchaseRow } from '@/features/expenses/Lib/purchaseTypes'
import { useFormatDate } from '@/lib/use-format-date'
import { cn } from '@/lib/utils'

function todayKey() {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function PurchasePaymentsDialog({
  open,
  onOpenChange,
  purchase,
  people,
  onCreatePerson,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  purchase: PurchaseRow | null
  people: string[]
  onCreatePerson: (name: string) => Promise<string | null>
  onSaved: () => Promise<void>
}) {
  const t = useTranslations('expenses')
  const tc = useTranslations('common')
  const confirm = useConfirm()
  const formatCurrency = useFormatCurrency()
  const { formatDate } = useFormatDate()
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayKey())
  const [paymentMethod, setPaymentMethod] = useState('cash')
  const [spentBy, setSpentBy] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [voidingId, setVoidingId] = useState<string | null>(null)
  const methodOptions = useMemo(
    () => ['cash', 'transfer', 'card', 'qr', 'other'],
    []
  )

  useEffect(() => {
    if (!open || !purchase) return
    setAmount(purchase.balance > 0 ? String(purchase.balance) : '')
    setDate(todayKey())
    setPaymentMethod('cash')
    setSpentBy(purchase.spentBy ?? '')
    setNote('')
  }, [open, purchase?.id, purchase?.balance]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!purchase) return null
  const paid = purchase.paidAmount ?? 0
  const balance = purchase.balance ?? Math.max(0, purchase.amount - paid)
  const payments = purchase.payments ?? []
  const activePayments = payments.filter((payment) => !payment.voidedAt)
  const canPay = purchase.status === 'posted' && balance > 0.005

  const submit = async () => {
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      toast.error(t('paymentAmountRequired'))
      return
    }
    if (value > balance + 0.005) {
      toast.error(t('paymentAmountExceeds', { amount: formatCurrency(balance) }))
      return
    }
    if (!paymentMethod.trim()) {
      toast.error(t('paymentMethodRequired'))
      return
    }
    setSaving(true)
    try {
      const result = await addPurchasePayment({
        expenseId: purchase.id,
        amount: value,
        date,
        paymentMethod,
        spentBy: spentBy || null,
        note: note || null,
        clientRequestId: `${purchase.id}-${Date.now()}`,
      })
      if (!result.success) {
        toast.error(result.error ?? t('paymentSaveFailed'))
        return
      }
      const nextBalance = result.data?.balance ?? Math.max(0, balance - value)
      if (nextBalance <= 0.005) toast.success(t('paymentSavedFull'))
      else toast.success(t('paymentSaved', { amount: formatCurrency(nextBalance) }))
      await onSaved()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('paymentSaveFailed'))
    } finally {
      setSaving(false)
    }
  }

  const voidPayment = async (paymentId: string, paymentAmount: number) => {
    const ok = await confirm({
      title: t('deletePayment'),
      description: t('deletePaymentConfirm', { amount: formatCurrency(paymentAmount) }),
      confirmLabel: t('deletePayment'),
      destructive: true,
    })
    if (!ok) return
    setVoidingId(paymentId)
    try {
      const result = await voidPurchasePayment({ id: paymentId, reason: 'Anulación desde gastos' })
      if (!result.success) {
        toast.error(result.error ?? t('paymentSaveFailed'))
        return
      }
      toast.success(t('paymentDeleted'))
      await onSaved()
    } finally {
      setVoidingId(null)
    }
  }

  let running = 0
  const history = payments.map((payment) => {
    if (!payment.voidedAt) running += payment.amount
    return { ...payment, runningPaid: running }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {purchase.paymentStatus === 'partial' ? t('paymentDialogTitle') : t('registerPayment')}
          </DialogTitle>
          <p className="text-muted-foreground text-xs">
            {t('paymentDialogDescription', {
              supplier: purchase.supplier || '-',
              date: formatDate(purchase.date),
              document: purchase.documentNumber || '-',
            })}
          </p>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-2 rounded-lg border p-3 text-center">
          <div>
            <p className="text-muted-foreground text-[10px] font-medium uppercase">
              {t('totalPurchase')}
            </p>
            <p className="text-sm font-bold tabular-nums">{formatCurrency(purchase.amount)}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-[10px] font-medium uppercase">
              {t('paid')}
            </p>
            <p className="text-sm font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
              {formatCurrency(paid)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground text-[10px] font-medium uppercase">
              {t('pendingBalance')}
            </p>
            <p
              className={cn(
                'text-sm font-bold tabular-nums',
                balance > 0.005 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600'
              )}
            >
              {formatCurrency(balance)}
            </p>
          </div>
        </div>

        {canPay ? (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void submit()
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="payment-amount">{t('paymentAmount')}</Label>
                <Input
                  id="payment-amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max={balance}
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  disabled={saving}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="payment-date">{t('paymentDate')}</Label>
                <Input
                  id="payment-date"
                  type="date"
                  value={date}
                  max={todayKey()}
                  onChange={(event) => setDate(event.target.value)}
                  disabled={saving}
                  required
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('paymentMethod')}</Label>
                <ExpensePaymentMethodCombobox
                  value={paymentMethod}
                  customMethods={methodOptions}
                  onChange={setPaymentMethod}
                  placeholder={t('paymentMethodPlaceholder')}
                  disabled={saving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="payment-spent-by">{t('paidBy')}</Label>
                <ExpensePersonCombobox
                  id="payment-spent-by"
                  value={spentBy}
                  people={people}
                  onChange={setSpentBy}
                  onCreate={onCreatePerson}
                  placeholder={t('spentByPlaceholder')}
                  disabled={saving}
                  className="h-9"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="payment-note">{t('paymentNote')}</Label>
              <Input
                id="payment-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('paymentNotePlaceholder')}
                maxLength={300}
                disabled={saving}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAmount(String(balance))}
                disabled={saving}
              >
                {t('useFullBalance')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('registerPayment')}
              </Button>
            </div>
          </form>
        ) : (
          <p className="rounded-md bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
            {purchase.status === 'voided' ? t('voided') : t('paymentAlreadyPaid')}
          </p>
        )}

        <div className="space-y-2">
          <h3 className="text-sm font-semibold">{t('paymentHistory')}</h3>
          {history.length === 0 ? (
            <p className="text-muted-foreground rounded-md border border-dashed p-4 text-center text-xs">
              {t('paymentHistoryEmpty')}
            </p>
          ) : (
            <div className="divide-y rounded-lg border">
              {history
                .slice()
                .reverse()
                .map((payment) => (
                  <div
                    key={payment.id}
                    className={cn(
                      'flex flex-wrap items-center gap-2 px-3 py-2 text-xs',
                      payment.voidedAt && 'opacity-50'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {formatDate(payment.dateKey)}
                        <span className="text-muted-foreground ml-2 font-normal">
                          {t(`paymentMethods.${payment.paymentMethod ?? 'other'}`) !==
                          `paymentMethods.${payment.paymentMethod ?? 'other'}`
                            ? t(`paymentMethods.${payment.paymentMethod ?? 'other'}`)
                            : payment.paymentMethod || '-'}
                        </span>
                        {payment.voidedAt && (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            {t('paymentVoided')}
                          </Badge>
                        )}
                      </p>
                      <p className="text-muted-foreground">
                        {[payment.spentBy, payment.note].filter(Boolean).join(' · ') || '-'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold tabular-nums">
                        {formatCurrency(payment.amount)}
                      </p>
                      <p className="text-muted-foreground text-[10px]">
                        {t('paymentBalanceAfter')}: {formatCurrency(payment.runningPaid)}
                      </p>
                    </div>
                    {!payment.voidedAt &&
                      purchase.status === 'posted' &&
                      purchase.purchaseType === 'credit' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-destructive h-8 w-8"
                        onClick={() => void voidPayment(payment.id, payment.amount)}
                        disabled={voidingId !== null}
                        aria-label={t('deletePayment')}
                      >
                        {voidingId === payment.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    )}
                  </div>
                ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {tc('shared.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
