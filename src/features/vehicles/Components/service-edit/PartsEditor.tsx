'use client'

import { useRef, useCallback, useState, useEffect, useId, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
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
import { FieldRow } from '@/components/line-item-field'
import { cn } from '@/lib/utils'
import { AppCard } from '@/components/app-card'
import { useModernWorkOrder } from '@/components/work-order-layout-context'
import mobileStyles from '../service-page/modern/mobile-work-order.module.css'
import { useFormatCurrency } from '@/components/currency-settings-context'
import { useTranslations } from 'next-intl'
import type { ServicePartInput } from '@/features/vehicles/Schema/serviceSchema'
import { partRowHasContent } from '@/features/vehicles/Lib/validateServiceForm'
import { emptyPart } from './form-types'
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
    value: string | number,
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
  categoryListId,
}: {
  id: string
  part: ServicePartInput
  index: number
  /** The datalist of categories the workshop's stock already uses. */
  categoryListId: string
  updatePart: (
    index: number,
    field: keyof ServicePartInput,
    value: string | number,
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
  const [detailsOpen, setDetailsOpen] = useState(false)
  const tMobile = useTranslations('service.mobileWork')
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
      data-details-open={detailsOpen}
      className={cn(
        'grid grid-cols-[auto_1fr] items-start gap-2 rounded-xl border border-border/80 bg-card/60 p-3 shadow-2xs hover:border-sky-500/30 transition-all',
        '@2xl:grid-cols-[24px_minmax(0,1fr)_minmax(0,2fr)_minmax(0,0.6fr)_minmax(0,0.9fr)_minmax(0,0.7fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_74px] @2xl:rounded-none @2xl:border-0 @2xl:bg-transparent @2xl:p-0 @2xl:shadow-none',
        isDragging && dragEnabled && 'z-10 opacity-75',
        modern && mobileStyles.partRow
      )}
    >
      <button
        type="button"
        className="flex h-9 w-6 cursor-grab items-center justify-center text-muted-foreground hover:text-foreground active:cursor-grabbing"
        {...(dragEnabled ? { ...attributes, ...listeners } : {})}
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <div className="grid min-w-0 grid-cols-2 gap-2.5 @2xl:contents">
        {/* Part Number & Category: spans full width on mobile, 1st column on desktop */}
        <FieldRow
          label={t('partNumber')}
          className={cn('col-span-2 @2xl:col-span-1', modern && mobileStyles.partDetail)}
        >
          <div className="flex w-full flex-col gap-1">
            <Input
              placeholder={t('partNumber')}
              value={part.partNumber ?? ''}
              onChange={(e) => updatePart(index, 'partNumber', e.target.value)}
              className="h-8 @2xl:h-9 text-xs @2xl:text-sm placeholder:text-[11px]"
            />
            <Input
              list={categoryListId}
              placeholder={t('category')}
              aria-label={t('category')}
              value={part.category ?? ''}
              onChange={(e) => updatePart(index, 'category', e.target.value)}
              className="h-7 text-xs placeholder:text-[11px]"
            />
          </div>
        </FieldRow>


        {/* Name: spans full width on mobile, 2nd column on desktop */}
        <FieldRow
          label={t('name')}
          className="col-span-2 order-first @2xl:order-none @2xl:col-span-1"
        >
          <div className="relative w-full">
            <Textarea
              placeholder={t('namePlaceholder')}
              value={part.name}
              onChange={(e) => updatePart(index, 'name', e.target.value)}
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
        </FieldRow>

        {/* Quantity */}
        <FieldRow label={t('qty')} className="col-span-1">
          <div className="relative w-full">
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={part.quantity}
              onChange={(e) => updatePart(index, 'quantity', e.target.value)}
              className={cn('h-8 @2xl:h-9 text-xs @2xl:text-sm placeholder:text-[11px]', part.unit && 'pr-9')}
            />
            {part.unit && (
              <span className="pointer-events-none absolute right-2 top-1/2 max-w-8 -translate-y-1/2 truncate text-xs text-muted-foreground">
                {part.unit}
              </span>
            )}
          </div>
        </FieldRow>

        {/* Unit Price on mobile (paired with Quantity), in table order on desktop */}
        <FieldRow
          label={t('unitCost')}
          hint={t('unitCostHint')}
          className={cn('col-span-1', modern && mobileStyles.partDetail)}
        >
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            placeholder={t('unitCost')}
            title={t('unitCostHint')}
            value={part.unitCost ?? 0}
            onChange={(e) => updatePart(index, 'unitCost', e.target.value)}
            onBlur={(e) => updatePart(index, 'unitCost', e.target.value, { commit: true })}
            className="h-8 @2xl:h-9 text-xs @2xl:text-sm placeholder:text-[11px]"
          />
        </FieldRow>

        {/* Markup Percent */}
        <FieldRow
          label={t('markupPercent')}
          hint={t('markupPercentHint')}
          className={cn('col-span-1', modern && mobileStyles.partDetail)}
        >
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
              className="h-8 @2xl:h-9 text-xs @2xl:text-sm pr-6 placeholder:text-[11px]"
            />
            <Percent className="pointer-events-none absolute right-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
          </div>
        </FieldRow>

        {/* Unit Price */}
        <FieldRow
          label={t('unitPrice')}
          className={cn('col-span-1', modern && mobileStyles.partDetail)}
        >
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            placeholder={t('optional')}
            value={part.unitPrice || ''}
            onChange={(e) => updatePart(index, 'unitPrice', e.target.value)}
            className="h-8 @2xl:h-9 text-xs @2xl:text-sm placeholder:text-[11px]"
          />
        </FieldRow>

        {modern && (
          <button
            type="button"
            aria-expanded={detailsOpen}
            className={mobileStyles.partToggle}
            onClick={() => setDetailsOpen(!detailsOpen)}
          >
            {tMobile('priceDetails')} {detailsOpen ? '−' : '+'}
          </button>
        )}
        {/* Total & Delete Action */}
        <div className="col-span-2 flex items-center justify-between border-t border-border/50 pt-2 @2xl:contents">
          <span className="text-xs text-muted-foreground font-medium @2xl:hidden">
            {t('total')}:
          </span>
          <div className="flex h-8 @2xl:h-9 items-center rounded-md bg-sky-500/10 @2xl:bg-muted/50 px-2.5 @2xl:px-3 text-xs @2xl:text-sm font-semibold text-sky-700 dark:text-sky-300 @2xl:text-foreground">
            {formatCurrency(part.total, currencyCode)}
          </div>
          <div className="flex items-center gap-0.5">
            <PartReceiptButton
              receiptUrl={part.receiptUrl}
              onChange={(url) => updatePart(index, 'receiptUrl', url)}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 @2xl:h-9 @2xl:w-9 shrink-0 text-muted-foreground hover:text-destructive active:scale-90"
              onClick={onDelete}
              aria-label={t('deleteRow')}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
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
            className="h-6 w-6 text-muted-foreground hover:text-destructive"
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
          className="h-8 w-8 @2xl:h-9 @2xl:w-9 text-muted-foreground hover:text-foreground"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          aria-label={t('uploadReceipt')}
          title={t('uploadReceipt')}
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
  hasInventory,
  inventoryParts = [],
  onOpenInventory,
  onScanBarcode,
  defaultMarkupPercent = 0,
  markupAppliesToInventory = false,
}: PartsEditorProps) {
  const formatCurrency = useFormatCurrency()
  const t = useTranslations('service.parts')
  const modern = useModernWorkOrder()
  const categoryListId = useId()
  const categories = useMemo(
    () =>
      [
        ...new Set(inventoryParts.map((p) => p.category?.trim()).filter(Boolean)),
      ].sort() as string[],
    [inventoryParts]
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
    const key = `part-${keyCounterRef.current++}`
    keysRef.current = [key, ...keysRef.current]
    setPartItems((prev) => [emptyPart(), ...prev])
  }, [setPartItems])

  const addPartAtEnd = useCallback(() => {
    const key = `part-${keyCounterRef.current++}`
    keysRef.current = [...keysRef.current, key]
    setPartItems((prev) => [...prev, emptyPart()])
  }, [setPartItems])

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
    <div className="flex flex-wrap gap-1.5">
      <PartsHelp />
      {defaultMarkupPercent > 0 && partItems.length > 0 && (
        <IconActionButton
          label={t('applyMarkup', { percent: defaultMarkupPercent })}
          icon={Percent}
          onClick={applyMarkupToAll}
        />
      )}
      {hasInventory && (
        <IconActionButton label={t('fromInventory')} icon={Package} onClick={onOpenInventory} />
      )}
      {onScanBarcode && (
        <IconActionButton label={t('scanBarcode')} icon={ScanBarcode} onClick={onScanBarcode} />
      )}
      <IconActionButton data-add-row label={t('addPart')} icon={Plus} onClick={addPartAtStart} />
    </div>
  )

  const body = (
    <>
      {partItems.length > 0 && (
        <>
          <datalist id={categoryListId}>
            {categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
          <div className="hidden grid-cols-[24px_minmax(0,1fr)_minmax(0,2fr)_minmax(0,0.6fr)_minmax(0,0.9fr)_minmax(0,0.7fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_74px] gap-2 text-xs font-medium text-muted-foreground @2xl:grid">
            <span className="w-6" />
            <span>{t('partNumber')}</span>
            <span>{t('name')}</span>
            <span>{t('qty')}</span>
            <span title={t('unitCostHint')}>{t('unitCost')}</span>
            <span title={t('markupPercentHint')}>{t('markupPercent')}</span>
            <span>{t('unitPrice')}</span>
            <span>{t('total')}</span>
            <span />
          </div>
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
                      categoryListId={categoryListId}
                      part={part}
                      index={i}
                      updatePart={updatePart}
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
                  categoryListId={categoryListId}
                  key={keysRef.current[i]}
                  id={keysRef.current[i]}
                  part={part}
                  index={i}
                  updatePart={updatePart}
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
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-sky-500/30 py-2 text-xs font-medium text-muted-foreground transition-all hover:border-sky-500/60 hover:bg-sky-500/5 hover:text-sky-600 active:scale-[0.99]"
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
          className="flex w-full items-center justify-center rounded-lg border border-dashed border-sky-500/30 py-3 text-muted-foreground transition-all hover:border-sky-500/60 hover:bg-sky-500/5 hover:text-sky-600 active:scale-95"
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
        badge={partItems.length || undefined}
        action={actions}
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


