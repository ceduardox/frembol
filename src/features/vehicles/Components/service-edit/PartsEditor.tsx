'use client'

import { useRef, useCallback, useState, useEffect, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Camera,
  FileText,
  GripVertical,
  Info,
  Loader2,
  Package,
  Percent,
  Plus,
  ScanBarcode,
  Trash2,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { IconActionButton } from '@/components/icon-action-button'
import { cn } from '@/lib/utils'
import { AppCard } from '@/components/app-card'
import { useModernWorkOrder } from '@/components/work-order-layout-context'
import { useFormatCurrency } from '@/components/currency-settings-context'
import { useTranslations } from 'next-intl'
import type { ServicePartInput } from '@/features/vehicles/Schema/serviceSchema'
import { partRowHasContent } from '@/features/vehicles/Lib/validateServiceForm'

import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

import { PartCategoryCombobox } from '@/features/inventory/Components/PartCategoryCombobox'
import { getInventoryCategories } from '@/features/inventory/Actions/inventoryActions'
import {
  PartNameSuggestions,
  type PartSuggestion,
} from '@/features/inventory/Components/PartNameSuggestions'
import {
  lineTotal,
  priceFromCostAndMarkup,
  resolvePartPrice,
} from '@/features/inventory/Lib/partPricing'

interface PartsEditorProps {
  partItems: ServicePartInput[]
  setPartItems: React.Dispatch<React.SetStateAction<ServicePartInput[]>>
  updatePart: (
    index: number,
    field: keyof ServicePartInput,
    value: string | number | boolean,
    options?: { commit?: boolean }
  ) => void
  partsSubtotal: number
  currencyCode: string
  hasInventory: boolean
  /** Stocked parts, used for the inline name suggestions. */
  inventoryParts?: PartSuggestion[]
  onOpenInventory: () => void
  onScanBarcode?: () => void
  /** Default markup % applied to new manually-added rows. Hidden from customers. */
  defaultMarkupPercent?: number
  /** When true, the bulk "Apply markup" button affects inventory-sourced rows too. */
  markupAppliesToInventory?: boolean
}

function SortablePartRow({
  id,
  part,
  index,
  updatePart,
  onDelete,
  currencyCode,
  t,
  dragEnabled,
  inventoryParts,
  onSelectSuggestion,
  defaultMarkupPercent,
  markupAppliesToInventory,
  categories,
}: {
  id: string
  part: ServicePartInput
  index: number
  /** Categories the workshop's stock already uses. */
  categories: string[]
  updatePart: (
    index: number,
    field: keyof ServicePartInput,
    value: string | number | boolean,
    options?: { commit?: boolean }
  ) => void
  onDelete: () => void
  currencyCode: string
  inventoryParts: PartSuggestion[]
  onSelectSuggestion: (index: number, part: PartSuggestion) => void
  defaultMarkupPercent: number
  markupAppliesToInventory: boolean
  t: (key: string) => string
  dragEnabled: boolean
}) {
  const modern = useModernWorkOrder()
  const formatCurrency = useFormatCurrency()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  })

  const style = dragEnabled
    ? {
        transform: CSS.Transform.toString(transform),
        transition,
      }
    : undefined

  const nameMissing = partRowHasContent(part) && !part.name.trim()

  return (
    <div
      ref={dragEnabled ? setNodeRef : undefined}
      style={style}
      className={cn(
        'rounded-xl border border-border/80 bg-card/60 p-3 shadow-2xs transition-all hover:border-sky-500/30 @2xl:p-4',
        part.showInPdf === false && 'border-dashed opacity-70',
        isDragging && dragEnabled && 'z-10 opacity-75'
      )}
    >
      <div className="flex items-start gap-2 @2xl:gap-3">
        <button
          type="button"
          className="flex h-9 w-6 shrink-0 cursor-grab items-center justify-center text-muted-foreground hover:text-foreground active:cursor-grabbing"
          {...(dragEnabled ? { ...attributes, ...listeners } : {})}
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-center justify-end gap-1">
            <label
              className="mr-auto flex cursor-pointer select-none items-center gap-1.5 text-[11px] text-muted-foreground"
              title={t('showInPdfHelp')}
            >
              <Checkbox
                checked={part.showInPdf !== false}
                onCheckedChange={(checked) =>
                  updatePart(index, 'showInPdf', checked === true)
                }
                aria-label={t('showInPdf')}
              />
              <span className="hidden @2xl:inline">{t('showInPdf')}</span>
              <span className="@2xl:hidden">{t('showInPdfShort')}</span>
            </label>
            {(!part.inventoryPartId || part.receiptUrl) && (
              <>
                <PartReceiptButton
                  receiptUrl={part.receiptUrl}
                  onChange={(url) => updatePart(index, 'receiptUrl', url)}
                />
                <FieldInfo text={t('helpReceipt')} label={t('uploadReceipt')} />
              </>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0 text-rose-500 hover:text-rose-400 active:scale-90"
              onClick={onDelete}
              aria-label={t('deleteRow')}
              title={t('helpDelete')}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)]">
            <LabeledField label={t('partNumber')} hint={t('helpPartNumber')} className="col-span-2 @2xl:col-span-1">
              <Input
                placeholder={t('partNumber')}
                value={part.partNumber ?? ''}
                onChange={(e) => updatePart(index, 'partNumber', e.target.value)}
                readOnly={!!part.inventoryPartId}
                className="h-9 text-sm placeholder:text-[11px]"
              />
            </LabeledField>

            <LabeledField label={t('category')} hint={t('helpCategory')} className="col-span-2 @2xl:col-span-1">
              <PartCategoryCombobox
                value={part.category ?? ''}
                categories={categories}
                onChange={(value) => updatePart(index, 'category', value)}
                placeholder={t('category')}
                disabled={!!part.inventoryPartId}
                className="h-9 text-sm"
              />
            </LabeledField>

            <LabeledField label={t('name')} hint={t('helpName')} className="col-span-2 @2xl:col-span-1">
              <div className="relative w-full">
                <Textarea
                  placeholder={t('namePlaceholder')}
                  value={part.name}
                  onChange={(e) => updatePart(index, 'name', e.target.value)}
                  readOnly={!!part.inventoryPartId}
                  rows={1}
                  aria-invalid={nameMissing}
                  className={cn(
                    'min-h-9 w-full resize-none font-medium text-sm placeholder:text-[11px]',
                    nameMissing && 'border-destructive focus-visible:ring-destructive'
                  )}
                />
                <PartNameSuggestions
                  query={part.name}
                  parts={inventoryParts}
                  disabled={!!part.inventoryPartId}
                  currencyCode={currencyCode}
                  defaultMarkupPercent={defaultMarkupPercent}
                  markupAppliesToInventory={markupAppliesToInventory}
                  onSelect={(picked) => onSelectSuggestion(index, picked)}
                />
              </div>
            </LabeledField>


          </div>

          <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-5">
            <LabeledField label={t('qty')} hint={t('helpQty')}>
              <div className="relative w-full">
                <Input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={part.quantity}
                  onChange={(e) => updatePart(index, 'quantity', e.target.value)}
                  className={cn('h-9 text-sm placeholder:text-[11px]', part.unit && 'pr-9')}
                />
                {part.unit && (
                  <span className="pointer-events-none absolute right-2 top-1/2 max-w-8 -translate-y-1/2 truncate text-xs text-muted-foreground">
                    {part.unit}
                  </span>
                )}
              </div>
            </LabeledField>

            <LabeledField label={t('unitCost')} hint={t('helpCost')}>
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder={t('unitCost')}
                title={t('unitCostHint')}
                value={part.unitCost ?? 0}
                readOnly={!!part.inventoryPartId}
                onChange={(e) => updatePart(index, 'unitCost', e.target.value)}
                onBlur={(e) => updatePart(index, 'unitCost', e.target.value, { commit: true })}
                className="h-9 text-sm placeholder:text-[11px]"
              />
            </LabeledField>

            <LabeledField label={t('markupPercent')} hint={t('helpMargin')}>
              <div className="relative w-full">
                <Input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.1"
                  placeholder={t('markupPercent')}
                  title={t('markupPercentHint')}
                  value={part.markupPercent || ''}
                  onChange={(e) => updatePart(index, 'markupPercent', e.target.value)}
                  className="h-9 pr-7 text-sm placeholder:text-[11px]"
                />
                <Percent className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              </div>
            </LabeledField>

            <LabeledField label={t('unitPrice')} hint={t('helpPrice')}>
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                placeholder={t('optional')}
                value={part.unitPrice || ''}
                onChange={(e) => updatePart(index, 'unitPrice', e.target.value)}
                className="h-9 text-sm placeholder:text-[11px]"
              />
            </LabeledField>

            <LabeledField label={t('total')} hint={t('helpTotal')} className="col-span-2 @2xl:col-span-1">
              <div className="flex h-9 items-center rounded-md bg-muted/50 px-3 text-sm font-semibold text-foreground">
                {formatCurrency(part.total, currencyCode)}
              </div>
            </LabeledField>
          </div>
        </div>
      </div>
    </div>
  )

}

function FieldInfo({ text, label }: { text: string; label: string }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="text-muted-foreground hover:text-sky-500 inline-flex h-4 w-4 items-center justify-center rounded-full"
          aria-label={label}
          title={label}
        >
          <Info className="h-3.5 w-3.5" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-3 text-xs">
        {text}
      </PopoverContent>
    </Popover>
  )
}

function LabeledField({
  label,
  hint,
  className,
  children,
}: {
  label: string
  hint?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span
        className="text-muted-foreground flex items-center gap-1 text-[11px] font-medium"
        title={hint}
      >
        {label}
        {hint && <FieldInfo text={hint} label={label} />}
      </span>
      {children}
    </div>
  )
}

function PartReceiptButton({
  receiptUrl,
  onChange,
}: {
  receiptUrl?: string | null
  onChange: (url: string) => void
}) {
  const t = useTranslations('service.parts')
  const [uploading, setUploading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const isImage = Boolean(receiptUrl && /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(receiptUrl))

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setUploading(true)
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await fetch('/api/protected/upload/service-files', { method: 'POST', body })
      if (!res.ok) {
        const error = await res.json().catch(() => null)
        toast.error(error?.error || t('receiptUploadFailed'))
        return
      }
      const data = (await res.json()) as { url: string }
      onChange(data.url)
    } catch {
      toast.error(t('receiptUploadFailed'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="flex items-center gap-0.5">
      <input
        ref={inputRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={handleFile}
      />
      {receiptUrl ? (
        <>
          <a
            href={receiptUrl}
            target="_blank"
            rel="noreferrer"
            title={t('receipt')}
            className="flex h-6 w-6 items-center justify-center overflow-hidden rounded border border-border/60 text-muted-foreground hover:text-foreground"
          >
            {isImage ? (
              <img src={receiptUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <FileText className="h-3.5 w-3.5" />
            )}
          </a>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-rose-500 hover:text-rose-400"
            onClick={() => onChange('')}
            aria-label={t('removeReceipt')}
            title={t('removeReceipt')}
          >
            <X className="h-3 w-3" />
          </Button>
        </>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 @2xl:h-9 @2xl:w-9 text-sky-500 hover:text-sky-400"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          aria-label={t('uploadReceipt')}
          title={t('helpReceipt')}
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Camera className="h-4 w-4" />
          )}
        </Button>
      )}
    </div>
  )
}

function PartsHelp() {
  const t = useTranslations('service.parts')
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8 shrink-0"
          aria-label={t('helpTitle')}
          title={t('helpTitle')}
        >
          <Info className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-4">
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold">{t('helpTitle')}</p>
            <p className="text-muted-foreground mt-0.5 text-xs">{t('helpIntro')}</p>
          </div>
          <dl className="space-y-2 text-xs">
            <HelpLine term={t('partNumber')} text={t('helpPartNumber')} />
            <HelpLine term={t('name')} text={t('helpName')} />
            <HelpLine term={t('qty')} text={t('helpQty')} />
            <HelpLine term={t('unitCost')} text={t('helpCost')} />
            <HelpLine term={t('markupPercent')} text={t('helpMargin')} />
            <HelpLine term={t('unitPrice')} text={t('helpPrice')} />
            <HelpLine term={t('total')} text={t('helpTotal')} />
            <HelpLine term={t('receipt')} text={t('helpReceipt')} />
          </dl>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function HelpLine({ term, text }: { term: string; text: string }) {
  return (
    <div>
      <dt className="font-semibold">{term}</dt>
      <dd className="text-muted-foreground">{text}</dd>
    </div>
  )
}

export function PartsEditor({
  partItems,
  setPartItems,
  updatePart,
  partsSubtotal,
  currencyCode,
  inventoryParts = [],
  onOpenInventory,
  onScanBarcode,
  defaultMarkupPercent = 0,
  markupAppliesToInventory = false,
}: PartsEditorProps) {
  const formatCurrency = useFormatCurrency()
  const t = useTranslations('service.parts')
  const modern = useModernWorkOrder()
  const [knownCategories, setKnownCategories] = useState<string[]>([])
  useEffect(() => {
    let active = true
    getInventoryCategories()
      .then((result) => {
        if (!active || !result.success || !result.data) return
        setKnownCategories(result.data)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  const categories = useMemo(
    () =>
      [
        ...new Set(
          [
            ...inventoryParts.map((p) => p.category?.trim()),
            ...knownCategories.map((category) => category.trim()),
          ].filter(Boolean)
        ),
      ].sort((a, b) => (a as string).localeCompare(b as string)) as string[],
    [inventoryParts, knownCategories]
  )
  const handleUpdatePart = useCallback(
    (
      index: number,
      field: keyof ServicePartInput,
      value: string | number | boolean,
      options?: { commit?: boolean }
    ) => {
      if (field === 'category' && typeof value === 'string' && value.trim()) {
        const category = value.trim()
        setKnownCategories((prev) =>
          prev.some((item) => item.toLowerCase() === category.toLowerCase())
            ? prev
            : [...prev, category].sort((a, b) => a.localeCompare(b))
        )
      }
      updatePart(index, field, value, options)
    },
    [updatePart]
  )
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const keyCounterRef = useRef(0)

  const handleSelectSuggestion = useCallback(
    (index: number, picked: PartSuggestion) => {
      setPartItems((prev) =>
        prev.map((row, i) => {
          if (i !== index) return row
          const { unitPrice, markupPercent } = resolvePartPrice(picked, {
            defaultMarkupPercent,
            markupAppliesToInventory,
          })
          return {
            ...row,
            name: picked.name,
            partNumber: picked.partNumber ?? '',
            unit: picked.unit ?? null,
            category: picked.category ?? null,
            unitCost: picked.unitCost,
            unitPrice,
            markupPercent,
            total: lineTotal(row.quantity, unitPrice),
            inventoryPartId: picked.id,
          }
        })
      )
    },
    [setPartItems, defaultMarkupPercent, markupAppliesToInventory]
  )
  const keysRef = useRef<string[]>([])

  while (keysRef.current.length < partItems.length) {
    keysRef.current.push(`part-${keyCounterRef.current++}`)
  }
  if (keysRef.current.length > partItems.length) {
    keysRef.current = keysRef.current.slice(0, partItems.length)
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event
      if (!over || active.id === over.id) return
      const oldIndex = keysRef.current.indexOf(active.id as string)
      const newIndex = keysRef.current.indexOf(over.id as string)
      if (oldIndex === -1 || newIndex === -1) return
      keysRef.current = arrayMove(keysRef.current, oldIndex, newIndex)
      setPartItems((prev) => arrayMove(prev, oldIndex, newIndex))
    },
    [setPartItems]
  )

  const addPartAtStart = useCallback(() => {
    onOpenInventory()
  }, [onOpenInventory])

  const addPartAtEnd = useCallback(() => {
    onOpenInventory()
  }, [onOpenInventory])

  const deletePart = useCallback(
    (index: number) => {
      keysRef.current = keysRef.current.filter((_, i) => i !== index)
      setPartItems((prev) => prev.filter((_, i) => i !== index))
    },
    [setPartItems]
  )

  const applyMarkupToAll = useCallback(() => {
    if (defaultMarkupPercent <= 0) return
    setPartItems((prev) =>
      prev.map((part) => {
        if (!markupAppliesToInventory && part.inventoryPartId) return part
        const cost = part.unitCost ?? 0
        if (cost <= 0) return part
        const newPrice = priceFromCostAndMarkup(cost, defaultMarkupPercent)
        return {
          ...part,
          markupPercent: defaultMarkupPercent,
          unitPrice: newPrice,
          total: lineTotal(part.quantity, newPrice),
        }
      })
    )
  }, [defaultMarkupPercent, markupAppliesToInventory, setPartItems])

  const actions = (
    <div className="flex flex-wrap justify-end gap-1.5">
      <PartsHelp />
      {defaultMarkupPercent > 0 && partItems.length > 0 && (
        <IconActionButton
          label={t('applyMarkup', { percent: defaultMarkupPercent })}
          icon={Percent}
          onClick={applyMarkupToAll}
        />
      )}
      <IconActionButton label={t('fromInventory')} icon={Package} onClick={onOpenInventory} />
      {onScanBarcode && (
        <IconActionButton label={t('scanBarcode')} icon={ScanBarcode} onClick={onScanBarcode} />
      )}
      <Button data-add-row size="sm" className="h-8 gap-1 px-2.5" onClick={addPartAtStart}>
        <Plus className="h-3.5 w-3.5" />
        {t('newPart')}
      </Button>
    </div>
  )

  const body = (
    <>
      {partItems.length > 0 && (
        <>
          {mounted ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext items={keysRef.current} strategy={verticalListSortingStrategy}>
                <div className="space-y-2.5 @2xl:space-y-2">
                  {partItems.map((part, i) => (
                    <SortablePartRow
                      key={keysRef.current[i]}
                      id={keysRef.current[i]}
                      categories={categories}
                      part={part}
                      index={i}
                      updatePart={handleUpdatePart}
                      onDelete={() => deletePart(i)}
                      currencyCode={currencyCode}
                      t={t}
                      dragEnabled
                      inventoryParts={inventoryParts}
                      onSelectSuggestion={handleSelectSuggestion}
                      defaultMarkupPercent={defaultMarkupPercent}
                      markupAppliesToInventory={markupAppliesToInventory}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <div className="space-y-2.5 @2xl:space-y-2">
              {partItems.map((part, i) => (
                <SortablePartRow
                  categories={categories}
                  key={keysRef.current[i]}
                  id={keysRef.current[i]}
                  part={part}
                  index={i}
                  updatePart={handleUpdatePart}
                  onDelete={() => deletePart(i)}
                  currencyCode={currencyCode}
                  t={t}
                  dragEnabled={false}
                  inventoryParts={inventoryParts}
                  onSelectSuggestion={handleSelectSuggestion}
                  defaultMarkupPercent={defaultMarkupPercent}
                  markupAppliesToInventory={markupAppliesToInventory}
                />
              ))}
            </div>
          )}
          <button
            type="button"
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-sky-500/40 bg-sky-500/5 py-2 text-xs font-medium text-sky-600 transition-all hover:border-sky-500/70 hover:bg-sky-500/10 hover:text-sky-700 active:scale-[0.99] dark:text-sky-400 dark:hover:text-sky-300"
            data-add-row
            onClick={addPartAtEnd}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('addPart')}</span>
          </button>
          {partItems.some((p) => !p.name.trim() && partRowHasContent(p)) && (
            <p className="rounded-md bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
              {t('nameMissingHint')}
            </p>
          )}
          <div className="flex items-center justify-end border-t border-border/50 pt-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground uppercase font-medium">
                Subtotal Repuestos:
              </span>
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                {formatCurrency(partsSubtotal, currencyCode)}
              </span>
            </div>
          </div>
        </>
      )}

      {partItems.length === 0 && (
        <button
          type="button"
          className="flex w-full items-center justify-center rounded-lg border border-dashed border-sky-500/40 bg-sky-500/5 py-3 text-sky-600 transition-all hover:border-sky-500/70 hover:bg-sky-500/10 hover:text-sky-700 active:scale-95 dark:text-sky-400 dark:hover:text-sky-300"
          data-add-row
          onClick={addPartAtEnd}
        >
          <Plus className="mr-1 h-4 w-4 text-sky-500" />
          <span className="text-sm">{t('addPart')}</span>
        </button>
      )}
    </>
  )

  if (modern) {
    return (
      <AppCard
        icon={Package}
        title={t('title')}
        description={t('description')}
        badge={partItems.length || undefined}
        action={actions}
        actionClassName="self-center"
        className="@container overflow-visible before:rounded-lg after:rounded-lg border-sky-500/20"
        contentClassName="space-y-2 px-3 sm:px-4"
      >
        {body}
      </AppCard>
    )
  }

  return (
    <div className="@container space-y-3 rounded-xl border border-sky-500/20 bg-card p-3 sm:p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
            <Package className="h-4 w-4" />
          </div>
          <h3 className="text-sm font-semibold tracking-tight text-foreground">{t('title')}</h3>
        </div>
        {actions}
      </div>
      {body}
    </div>
  )
}











