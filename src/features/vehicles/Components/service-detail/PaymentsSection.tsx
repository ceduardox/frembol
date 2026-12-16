'use client'

import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DateInput } from '@/components/ui/date-input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Camera, Check, CreditCard, FileText, Loader2, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useFormatCurrency } from '@/components/currency-settings-context'
import { useFormatDate } from '@/lib/use-format-date'
import { paymentStatusColors, paymentStatusLabels } from './types'
import type { Payment } from './types'
import { getPaymentRecipients } from '@/features/payments/Actions/paymentRecipientActions'
import { useModernWorkOrder } from '@/components/work-order-layout-context'

interface PaymentsSectionProps {
  payments: Payment[]
  paymentStatus: string
  manuallyPaid: boolean
  totalPaid: number
  displayTotal: number
  balanceDue: number
  currencyCode: string
  onCreatePayment: (data: {
    amount: number
    date: string
    method: string
    note?: string
    receivedBy?: string
    receiptUrl?: string
  }) => Promise<boolean>
  onUpdatePayment: (
    id: string,
    data: {
      amount: number
      date: string
      method: string
      note?: string
      receivedBy?: string
      receiptUrl?: string
    }
  ) => Promise<boolean>
  onDeletePayment: (id: string) => void
  onTogglePaid: () => void
  paymentLoading: boolean
  deletingPayment: string | null
  /**
   * Bumped by something elsewhere on the page that wants a payment taken (the
   * bar along the bottom of the overhauled page): the form opens and is
   * brought into view. The number only has to change; its value means nothing.
   */
  openFormSignal?: number
  /** One more way to be paid, drawn beside "Record payment": the pay code. */
  extraAction?: ReactNode
  /** Wash services: point at the editable price lines before taking payment. */
  showPriceAdjust?: boolean
  isProforma?: boolean
}

export function PaymentsSection({
  payments,
  paymentStatus,
  manuallyPaid,
  totalPaid,
  displayTotal,
  balanceDue,
  currencyCode,
  onCreatePayment,
  onUpdatePayment,
  onDeletePayment,
  onTogglePaid,
  paymentLoading,
  deletingPayment,
  openFormSignal = 0,
  extraAction = null,
  showPriceAdjust = false,
  isProforma = false,
}: PaymentsSectionProps) {
  const formatCurrency = useFormatCurrency()
  const t = useTranslations('service.payments')
  const tc = useTranslations('common.buttons')
  const modern = useModernWorkOrder()
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Payment | null>(null)
  const [paymentMethod, setPaymentMethod] = useState('other')
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0])
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentNote, setPaymentNote] = useState('')
  const [paymentReceivedBy, setPaymentReceivedBy] = useState('')
  const [paymentReceiptUrl, setPaymentReceiptUrl] = useState('')
  const [uploadingReceipt, setUploadingReceipt] = useState(false)
  const [recipients, setRecipients] = useState<{ id: string; name: string }[]>([])
  const { formatDate } = useFormatDate()
  const formRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<HTMLDivElement>(null)
  const receiptFileRef = useRef<HTMLInputElement>(null)
  const receiptCameraRef = useRef<HTMLInputElement>(null)
  const paidInFull = displayTotal > 0 && balanceDue <= 0.005
  const methodLabel = (value: string) => {
    const key = `methodOptions.${value}`
    const label = t(key as Parameters<typeof t>[0])
    return label === key ? value : label
  }

  useEffect(() => {
    getPaymentRecipients().then((result) => {
      setRecipients(result.success && result.data ? result.data : [])
    })
  }, [])

  useEffect(() => {
    if (openFormSignal === 0) return
    // A settled invoice takes no more money; an existing payment is edited
    // from its own row instead.
    if (displayTotal > 0 && balanceDue <= 0) return
    setEditing(null)
    setPaymentAmount(balanceDue > 0 ? balanceDue.toFixed(2) : '')
    setPaymentDate(new Date().toISOString().split('T')[0])
    setPaymentMethod('other')
    setPaymentNote('')
    setPaymentReceivedBy('')
    setPaymentReceiptUrl('')
    setShowForm(true)
    // After the form has been drawn, so the view lands on it and not above it.
    requestAnimationFrame(() => {
      sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      formRef.current?.querySelector<HTMLInputElement>('[name="paymentAmount"]')?.focus()
    })
  }, [openFormSignal])

  const openAdd = () => {
    setEditing(null)
    setPaymentAmount(balanceDue > 0 ? balanceDue.toFixed(2) : '')
    setPaymentDate(new Date().toISOString().split('T')[0])
    setPaymentMethod('other')
    setPaymentNote('')
    setPaymentReceivedBy('')
    setPaymentReceiptUrl('')
    setShowForm(true)
  }

  const openEdit = (payment: Payment) => {
    setEditing(payment)
    setPaymentAmount(payment.amount.toFixed(2))
    setPaymentDate(new Date(payment.date).toISOString().slice(0, 10))
    setPaymentMethod(payment.method)
    setPaymentNote(payment.note ?? '')
    setPaymentReceivedBy(payment.receivedBy ?? '')
    setPaymentReceiptUrl(payment.receiptUrl ?? '')
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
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
      setPaymentReceiptUrl(data.url)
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

  const handleSubmit = async () => {
    const amount = Number(paymentAmount)
    if (!amount || amount <= 0) return
    const payload = {
      amount,
      date: paymentDate || new Date().toISOString(),
      method: paymentMethod,
      note: paymentNote || undefined,
      receivedBy: paymentReceivedBy || undefined,
      receiptUrl: paymentReceiptUrl || undefined,
    }
    const success = editing
      ? await onUpdatePayment(editing.id, payload)
      : await onCreatePayment(payload)
    if (success) {
      setShowForm(false)
      setEditing(null)
      setPaymentAmount('')
      setPaymentNote('')
      setPaymentMethod('other')
      setPaymentReceivedBy('')
      setPaymentReceiptUrl('')
    }
  }

  // This sits inside the work order form, where Enter would save the whole job
  // (and on a locked invoice be refused). Here Enter records the payment.
  const paymentForm = (
    <div
      ref={formRef}
      className="space-y-3 rounded-lg border p-3"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
          e.preventDefault()
          if (!paymentLoading) void handleSubmit()
        }
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="paymentAmount" className="text-xs">
            {t('amount')}
          </Label>
          <Input
            id="paymentAmount"
            name="paymentAmount"
            type="number"
            step="0.01"
            min="0.01"
            value={paymentAmount}
            onChange={(e) => setPaymentAmount(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="paymentDate" className="text-xs">
            {t('date')}
          </Label>
          <DateInput
            id="paymentDate"
            name="paymentDate"
            value={paymentDate}
            onChange={setPaymentDate}
          />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">{t('method')}</Label>
          <Select value={paymentMethod} onValueChange={setPaymentMethod}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="cash">{t('methodOptions.cash')}</SelectItem>
              <SelectItem value="card">{t('methodOptions.card')}</SelectItem>
              <SelectItem value="transfer">{t('methodOptions.transfer')}</SelectItem>
              <SelectItem value="qr">{t('methodOptions.qr')}</SelectItem>
              <SelectItem value="other">{t('methodOptions.other')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {recipients.length > 0 && (
          <div className="space-y-1">
            <Label className="text-xs">{t('receivedBy')}</Label>
            <Select
              value={paymentReceivedBy || '__none__'}
              onValueChange={(value) => setPaymentReceivedBy(value === '__none__' ? '' : value)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">{t('receivedByNone')}</SelectItem>
                {recipients.map((recipient) => (
                  <SelectItem key={recipient.id} value={recipient.name}>
                    {recipient.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-1">
          <Label htmlFor="paymentNote" className="text-xs">
            {t('note')}
          </Label>
          <Input
            id="paymentNote"
            name="paymentNote"
            placeholder={t('notePlaceholder')}
            value={paymentNote}
            onChange={(e) => setPaymentNote(e.target.value)}
          />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs">{t('receipt')}</Label>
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
            {paymentReceiptUrl && (
              <>
                <a
                  href={paymentReceiptUrl}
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
                  onClick={() => setPaymentReceiptUrl('')}
                >
                  <X className="mr-1 h-3.5 w-3.5" />
                  {t('removeReceipt')}
                </Button>
              </>
            )}
          </div>
          <p className="text-muted-foreground text-[11px]">{t('receiptHint')}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="button" size="sm" disabled={paymentLoading} onClick={handleSubmit}>
          {paymentLoading && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
          {editing ? t('updatePayment') : t('savePayment')}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={closeForm}>
          {tc('cancel')}
        </Button>
      </div>
    </div>
  )

  // The overhauled page draws this inside its invoice card: no frame, what
  // has come in as one line each, the balance as the figure nobody can miss,
  // and taking a payment as the one big button under it.
  if (modern) {
    return (
      <div ref={sectionRef} className="space-y-3" data-testid="payments-section">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {t('received')}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            disabled={paymentLoading || isProforma}
            onClick={onTogglePaid}
          >
            {paymentLoading ? (
              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
            ) : manuallyPaid ? (
              <X className="mr-1 h-3 w-3" />
            ) : (
              <Check className="mr-1 h-3 w-3" />
            )}
            {manuallyPaid ? t('markUnpaid') : t('markPaid')}
          </Button>
        </div>

        {isProforma ? (
          <p className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-xs text-purple-700 dark:text-purple-300">
            {t('proformaBlocked')}
          </p>
        ) : payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('noneYet')}</p>
        ) : (
          <ul className="space-y-1.5">
            {payments.map((payment) => (
              <li
                key={payment.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300"
              >
                <span className="min-w-0 break-words">
                  <strong className="font-semibold">{methodLabel(payment.method)}</strong>
                  {' · '}
                  {formatDate(new Date(payment.date))}
                  {payment.note ? ` · ${payment.note}` : ''}
                  {payment.receivedBy ? ` · ${payment.receivedBy}` : ''}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="font-mono font-medium tabular-nums">
                    {formatCurrency(-payment.amount, currencyCode)}
                  </span>
                  {payment.receiptUrl && (
                    <a
                      href={payment.receiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-current opacity-60 hover:opacity-100"
                      title={t('viewReceipt')}
                    >
                      <FileText className="h-3.5 w-3.5" />
                    </a>
                  )}
                   <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-current opacity-60 hover:bg-transparent hover:text-foreground hover:opacity-100"
                    onClick={() => openEdit(payment)}
                    aria-label={tc('edit')}
                  >
                    <Pencil className="h-3 w-3" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-current opacity-60 hover:bg-transparent hover:text-destructive hover:opacity-100"
                    disabled={deletingPayment === payment.id}
                    onClick={() => onDeletePayment(payment.id)}
                    aria-label={tc('delete')}
                  >
                    {deletingPayment === payment.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2 className="h-3 w-3" />
                    )}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-baseline justify-between rounded-lg bg-foreground px-4 py-4 text-background">
          <span className="text-xs font-medium uppercase tracking-wider opacity-70">
            {t('balanceDue')}
          </span>
          <span
            className="order-number text-3xl font-bold leading-none tabular-nums"
            data-testid="balance-due"
          >
            {formatCurrency(balanceDue, currencyCode)}
          </span>
        </div>

        {isProforma ? null : showForm ? (
          paymentForm
        ) : paidInFull ? (
          <p className="text-center text-sm text-muted-foreground">{t('paidInFull')}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <Button type="button" className="h-11 w-full" onClick={openAdd}>
              <Plus className="mr-1 h-4 w-4" />
              {t('recordPayment')}
            </Button>
            {extraAction && <div className="[&>button]:h-10 [&>button]:w-full">{extraAction}</div>}
          </div>
        )}
      </div>
    )
  }

  return (
    <TooltipProvider>
      <div className="rounded-lg border p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <CreditCard className="h-3.5 w-3.5" />
              {t('title')}
            </h3>
            <Badge
              variant="outline"
              className={`text-xs ${paymentStatusColors[paymentStatus] || ''}`}
            >
              {paymentStatusLabels[paymentStatus] || 'Unpaid'}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              disabled={paymentLoading || isProforma}
              onClick={onTogglePaid}
            >
              {paymentLoading ? (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              ) : manuallyPaid ? (
                <X className="mr-1 h-3 w-3" />
              ) : (
                <Check className="mr-1 h-3 w-3" />
              )}
              {manuallyPaid ? t('markUnpaid') : t('markPaid')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={openAdd}
              disabled={paidInFull || isProforma}
            >
              <Plus className="mr-1 h-3 w-3" />
              {t('recordPayment')}
            </Button>
            {extraAction && <div className="[&>button]:h-7 [&>button]:text-xs">{extraAction}</div>}
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">{t('totalPaid')}</span>
            <span className="font-medium">
              {formatCurrency(totalPaid, currencyCode)} /{' '}
              {formatCurrency(displayTotal, currencyCode)}
            </span>
          </div>

          {showPriceAdjust && !paidInFull && (
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById('job-labor')
                  ?.scrollIntoView({ block: 'start', behavior: 'smooth' })
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-2 hover:underline"
            >
              <Pencil className="h-3 w-3" />
              {t('adjustPrice')}
            </button>
          )}

          {isProforma ? (
            <p className="rounded-lg border border-purple-500/30 bg-purple-500/10 px-3 py-2 text-xs text-purple-700 dark:text-purple-300">
              {t('proformaBlocked')}
            </p>
          ) : (
            showForm && paymentForm
          )}

          {payments.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-1.5 font-medium">{t('date')}</th>
                    <th className="pb-1.5 text-right font-medium">{t('amount')}</th>
                    <th className="pb-1.5 font-medium">{t('method')}</th>
                    <th className="pb-1.5 font-medium">{t('note')}</th>
                    <th className="pb-1.5 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="py-1.5">{formatDate(new Date(payment.date))}</td>
                      <td className="py-1.5 text-right font-medium">
                        {formatCurrency(payment.amount, currencyCode)}
                      </td>
                      <td className="py-1.5">
                        <Badge variant="outline" className="text-xs">
                          {methodLabel(payment.method)}
                        </Badge>
                      </td>
                      <td className="py-1.5 text-muted-foreground">{payment.note || '-'}{payment.receivedBy ? ` · ${payment.receivedBy}` : ''}</td>
                      <td className="py-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="mr-1 h-6 w-6 text-muted-foreground hover:text-foreground"
                          onClick={() => openEdit(payment)}
                          aria-label={tc('edit')}
                        >
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 text-muted-foreground hover:text-destructive"
                              disabled={deletingPayment === payment.id}
                              onClick={() => onDeletePayment(payment.id)}
                              aria-label={tc('delete')}
                            >
                              {deletingPayment === payment.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Trash2 className="h-3 w-3" />
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{tc('delete')}</TooltipContent>
                        </Tooltip>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </TooltipProvider>
  )
}



