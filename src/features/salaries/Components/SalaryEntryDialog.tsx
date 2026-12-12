'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Camera, Loader2, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Textarea } from '@/components/ui/textarea'
import { addSalaryEntry } from '../Actions/salaryActions'
import { todayIso } from '../Lib/salaryPeriod'
import type { SalaryEntryType, SalaryProfileView } from '../Lib/types'

export type SalaryEntryMode = 'advance' | 'deduction' | 'payment'

export function SalaryEntryDialog({
  open,
  onOpenChange,
  profile,
  mode,
  pending,
  currencyCode,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profile: SalaryProfileView
  mode: SalaryEntryMode
  pending: number
  currencyCode: string
}) {
  const t = useTranslations('common.salaries')
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptPreview, setReceiptPreview] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayIso())
  const [category, setCategory] = useState<'absence' | 'other'>('absence')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setAmount(mode === 'payment' && pending > 0 ? String(pending) : '')
    setDate(todayIso())
    setCategory('absence')
    setNote('')
    setReceiptFile(null)
    setReceiptPreview('')
    if (fileRef.current) fileRef.current.value = ''
    if (cameraRef.current) cameraRef.current.value = ''
  }, [open, mode, pending])

  useEffect(() => {
    return () => {
      if (receiptPreview) URL.revokeObjectURL(receiptPreview)
    }
  }, [receiptPreview])

  const chooseReceipt = (file: File | undefined) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error(t('receiptUploadFailed'))
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t('receiptUploadFailed'))
      return
    }
    setReceiptFile(file)
    setReceiptPreview(URL.createObjectURL(file))
  }

  const submit = async () => {
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error(t('invalidAmount'))
      return
    }

    setSaving(true)
    const result = await addSalaryEntry({
      profileId: profile.id,
      type: mode as SalaryEntryType,
      amount: parsedAmount,
      effectiveDate: date,
      category: mode === 'deduction' ? category : undefined,
      note: note.trim() || undefined,
    })

    if (!result.success || !result.data) {
      setSaving(false)
      toast.error(result.error || t('saveFailed'))
      return
    }

    const entryId = result.data.id
    if (mode === 'advance' && receiptFile) {
      const body = new FormData()
      body.append('file', receiptFile)
      const upload = await fetch(`/api/protected/salaries/entries/${entryId}/receipt`, {
        method: 'POST',
        body,
      })
      if (!upload.ok) toast.error(t('receiptUploadFailed'))
    }

    setSaving(false)
    toast.success(t('entryAdded'))
    onOpenChange(false)
    router.refresh()

    if (mode === 'payment') {
      const link = document.createElement('a')
      link.href = `/api/protected/salaries/entries/${entryId}/receipt-pdf`
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      document.body.appendChild(link)
      link.click()
      link.remove()
    }
  }

  const title =
    mode === 'advance'
      ? t('addAdvance')
      : mode === 'deduction'
        ? t('addDeduction')
        : t('registerPayment')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('entryFor', { name: profile.name })}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="salary-entry-amount">
                {t('amount')} ({currencyCode})
              </Label>
              <Input
                id="salary-entry-amount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="salary-entry-date">{t('date')}</Label>
              <DateInput
                id="salary-entry-date"
                name="salaryEntryDate"
                value={date}
                onChange={setDate}
                className="h-10"
              />
            </div>
          </div>

          {mode === 'deduction' && (
            <div className="space-y-2">
              <Label>{t('reason')}</Label>
              <Select
                value={category}
                onValueChange={(value) => setCategory(value as 'absence' | 'other')}
                disabled={saving}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="absence">{t('absence')}</SelectItem>
                  <SelectItem value="other">{t('other')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="salary-entry-note">{t('note')}</Label>
            <Textarea
              id="salary-entry-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t('notePlaceholder')}
              rows={2}
              disabled={saving}
            />
          </div>

          {mode === 'advance' && (
            <div className="space-y-2 rounded-lg border border-dashed p-3">
              <Label htmlFor="salary-receipt-image">{t('receiptImage')}</Label>
              <input
                ref={fileRef}
                id="salary-receipt-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={saving}
                onChange={(event) => {
                  chooseReceipt(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
              <input
                ref={cameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={saving}
                onChange={(event) => {
                  chooseReceipt(event.target.files?.[0])
                  event.target.value = ''
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload className="mr-1 h-3.5 w-3.5" />
                  {t('uploadFile')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => cameraRef.current?.click()}
                >
                  <Camera className="mr-1 h-3.5 w-3.5" />
                  {t('takePhoto')}
                </Button>
              </div>
              {receiptFile && receiptPreview && (
                <div className="bg-muted/30 flex items-center gap-2 rounded-md border p-2">
                  <img
                    src={receiptPreview}
                    alt=""
                    className="h-12 w-12 rounded object-cover"
                  />
                  <span className="min-w-0 flex-1 truncate text-xs">{receiptFile.name}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive h-7"
                    disabled={saving}
                    onClick={() => {
                      setReceiptFile(null)
                      setReceiptPreview('')
                      if (fileRef.current) fileRef.current.value = ''
                      if (cameraRef.current) cameraRef.current.value = ''
                    }}
                  >
                    <X className="mr-1 h-3.5 w-3.5" />
                    {t('removeFile')}
                  </Button>
                </div>
              )}
              <p className="text-muted-foreground text-xs">{t('receiptImageHint')}</p>
            </div>
          )}

          {mode === 'payment' && (
            <p className="text-muted-foreground text-xs">
              {t('paymentHint', { amount: pending.toFixed(2) })}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t('cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {mode === 'payment' ? t('registerPayment') : t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}




