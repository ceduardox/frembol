'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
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
import { useFormatCurrency } from '@/components/currency-settings-context'
import { ExpensePersonCombobox } from './ExpensePersonCombobox'
import { SupplierCombobox } from './SupplierCombobox'
import { updateInventoryPurchase } from '@/features/expenses/Actions/purchaseActions'
import type { PurchaseRow, SupplierRow } from '@/features/expenses/Lib/purchaseTypes'

export function EditPurchaseDialog({
  open,
  onOpenChange,
  purchase,
  suppliers,
  people,
  onCreatePerson,
  onCreateSupplier,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  purchase: PurchaseRow | null
  suppliers: SupplierRow[]
  people: string[]
  onCreatePerson: (name: string) => Promise<string | null>
  onCreateSupplier: (
    name: string
  ) => Promise<{ id: string; name: string } | null>
  onSaved: () => Promise<void>
}) {
  const t = useTranslations('expenses')
  const tc = useTranslations('common')
  const formatCurrency = useFormatCurrency()
  const [supplierId, setSupplierId] = useState('')
  const [supplierName, setSupplierName] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [spentBy, setSpentBy] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open || !purchase) return
    setSupplierId(purchase.supplierId ?? '')
    setSupplierName(purchase.supplier ?? '')
    setDocumentNumber(purchase.documentNumber ?? '')
    setDescription(purchase.description ?? '')
    setDueDate(purchase.dueDateKey ?? '')
    setSpentBy(purchase.spentBy ?? '')
  }, [open, purchase?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!purchase) return null
  const isCredit = purchase.purchaseType === 'credit'
  const supplierOptions = suppliers.filter(
    (supplier) => supplier.isActive || supplier.id === purchase.supplierId
  )

  const submit = async () => {
    if (isCredit && !supplierId && !supplierName.trim()) {
      toast.error(t('supplierRequiredForCredit'))
      return
    }
    if (dueDate && dueDate < purchase.date.slice(0, 10)) {
      toast.error(t('dueDateInvalid'))
      return
    }
    setSaving(true)
    try {
      const result = await updateInventoryPurchase({
        id: purchase.id,
        supplierId: supplierId || null,
        supplier: supplierName,
        documentNumber,
        description,
        dueDate: dueDate || null,
        spentBy: spentBy || null,
      })
      if (!result.success) {
        toast.error(result.error ?? t('purchaseUpdateFailed'))
        return
      }
      toast.success(t('purchaseUpdated'))
      await onSaved()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('purchaseUpdateFailed'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('editPurchase')}</DialogTitle>
          <p className="text-muted-foreground text-xs">
            {t('editPurchaseDescription')}
          </p>
        </DialogHeader>

        <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
          <span className="font-medium">{purchase.supplier || '-'}</span>
          <span className="text-muted-foreground">
            {t('totalPurchase')}: {formatCurrency(purchase.amount)} · {t('paid')}:{' '}
            {formatCurrency(purchase.paidAmount)} · {t('balance')}:{' '}
            {formatCurrency(purchase.balance)}
          </span>
        </div>

        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="edit-purchase-supplier">
              {t('supplier')}
              {isCredit ? ' *' : ''}
            </Label>
            <SupplierCombobox
              id="edit-purchase-supplier"
              value={supplierId}
              suppliers={supplierOptions}
              onChange={(value) => {
                setSupplierId(value)
                setSupplierName(
                  supplierOptions.find((supplier) => supplier.id === value)?.name ?? ''
                )
              }}
              onCreate={onCreateSupplier}
              placeholder={t('supplierPlaceholder')}
              disabled={saving}
              className="h-9"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-purchase-document">{t('documentNumber')}</Label>
              <Input
                id="edit-purchase-document"
                value={documentNumber}
                onChange={(event) => setDocumentNumber(event.target.value)}
                maxLength={120}
                disabled={saving}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-purchase-due-date">{t('dueDate')}</Label>
              <Input
                id="edit-purchase-due-date"
                type="date"
                value={dueDate}
                min={purchase.date.slice(0, 10)}
                onChange={(event) => setDueDate(event.target.value)}
                disabled={saving}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-purchase-description">{t('descriptionLabel')}</Label>
            <Input
              id="edit-purchase-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={300}
              disabled={saving}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-purchase-spent-by">{t('spentBy')}</Label>
            <ExpensePersonCombobox
              id="edit-purchase-spent-by"
              value={spentBy}
              people={people}
              onChange={setSpentBy}
              onCreate={onCreatePerson}
              placeholder={t('spentByPlaceholder')}
              disabled={saving}
              className="h-9"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              {tc('buttons.cancel')}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {tc('buttons.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
