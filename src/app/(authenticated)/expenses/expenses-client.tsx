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
  Package,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Users,
  Wallet,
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
import {
  createExpense,
  deleteExpense,
  getExpenses,
  updateExpense,
} from '@/features/expenses/Actions/expenseActions'
import {
  createInventoryPurchase,
  getInventoryPurchases,
  voidInventoryPurchase,
} from '@/features/expenses/Actions/purchaseActions'
import { getInventoryPartsList } from '@/features/inventory/Actions/inventoryActions'
import {
  addExpensePerson,
  deleteExpensePerson,
  renameExpensePerson,
} from '@/features/expenses/Actions/expensePersonActions'
import { ExpensePersonCombobox } from '@/features/expenses/Components/ExpensePersonCombobox'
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
  spentByOptions: string[]
}

type InventoryOption = {
  id: string
  name: string
  partNumber: string | null
  category: string | null
  unit: string | null
  quantity: number
  unitCost: number
}

type PurchaseItemRow = {
  id: string
  inventoryPartId: string | null
  name: string
  partNumber: string | null
  category: string | null
  unit: string | null
  quantity: number
  unitCost: number
  totalCost: number
  costMode: string | null
  unitCostBefore: number | null
  unitCostAfter: number | null
}

type PurchaseRow = {
  id: string
  status: string
  date: string
  amount: number
  supplier: string | null
  documentNumber: string | null
  description: string | null
  paymentMethod: string | null
  spentBy: string | null
  receiptUrl: string | null
  voidReason: string | null
  items: PurchaseItemRow[]
}

type ExpensePerson = { id: string; name: string }

type PurchaseDraftItem = {
  inventoryPartId: string
  name: string
  partNumber: string
  category: string
  unit: string
  quantity: string
  unitCost: string
}

function todayKey() {
  return formatDateFns(new Date(), 'yyyy-MM-dd')
}

export function ExpensesClient({
  initialData,
  initialPurchases,
  inventoryParts,
  initialPeople = [],
  initialFrom,
  initialTo,
}: {
  initialData: ExpensesData
  initialPurchases: { purchases: PurchaseRow[]; total: number }
  inventoryParts: InventoryOption[]
  initialPeople?: ExpensePerson[]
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
  const [spentByOptions, setSpentByOptions] = useState(initialData.spentByOptions ?? [])
  const [people, setPeople] = useState<ExpensePerson[]>(initialPeople)
  const [peopleDialogOpen, setPeopleDialogOpen] = useState(false)
  const [newPersonName, setNewPersonName] = useState('')
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null)
  const [editingPersonName, setEditingPersonName] = useState('')
  const [purchases, setPurchases] = useState(initialPurchases.purchases)
  const [purchasesTotal, setPurchasesTotal] = useState(initialPurchases.total)
  const [inventoryOptions, setInventoryOptions] = useState(inventoryParts)
  const [from, setFrom] = useState(initialFrom)
  const [to, setTo] = useState(initialTo)
  const [spentByFilter, setSpentByFilter] = useState('')
  const [dialogKind, setDialogKind] = useState<'operating' | 'purchase'>('operating')
  const [supplier, setSupplier] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [costMode, setCostMode] = useState<'last' | 'average' | 'keep'>('average')
  const [purchaseItems, setPurchaseItems] = useState<PurchaseDraftItem[]>([])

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
    setSupplier('')
    setDocumentNumber('')
    setCostMode('average')
    setPurchaseItems([])
  }

  const emptyPurchaseItem = (): PurchaseDraftItem => ({
    inventoryPartId: '',
    name: '',
    partNumber: '',
    category: '',
    unit: '',
    quantity: '1',
    unitCost: '',
  })

  const updatePurchaseItem = (index: number, patch: Partial<PurchaseDraftItem>) => {
    setPurchaseItems((current) =>
      current.map((item, i) => (i === index ? { ...item, ...patch } : item))
    )
  }

  const selectPurchaseItemPart = (index: number, partId: string) => {
    if (!partId) {
      updatePurchaseItem(index, {
        inventoryPartId: '',
        name: '',
        partNumber: '',
        category: '',
        unit: '',
      })
      return
    }
    const part = inventoryOptions.find((candidate) => candidate.id === partId)
    updatePurchaseItem(index, {
      inventoryPartId: partId,
      name: part?.name ?? '',
      partNumber: part?.partNumber ?? '',
      category: part?.category ?? '',
      unit: part?.unit ?? '',
      unitCost: part ? String(part.unitCost) : '',
    })
  }

  const purchaseDraftTotal = purchaseItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0),
    0
  )
  const peopleNames = useMemo(
    () =>
      [...new Set([...people.map((person) => person.name), ...spentByOptions])].sort(
        (a, b) => a.localeCompare(b)
      ),
    [people, spentByOptions]
  )

  const createExpensePerson = async (name: string): Promise<string | null> => {
    const result = await addExpensePerson(name)
    if (!result.success || !result.data) {
      toast.error(result.error ?? t('failed'))
      return null
    }
    const saved = result.data
    setPeople((current) => {
      const next = current.filter(
        (person) => person.name.toLowerCase() !== saved.name.toLowerCase()
      )
      return [...next, saved].sort((a, b) => a.name.localeCompare(b.name))
    })
    return saved.name
  }

  const loadRange = async (
    rangeFrom: string,
    rangeTo: string,
    person: string = spentByFilter
  ) => {
    const [result, purchasesResult, inventoryResult] = await Promise.all([
      getExpenses({
        from: rangeFrom,
        to: rangeTo,
        spentBy: person || undefined,
      }),
      getInventoryPurchases({
        from: rangeFrom,
        to: rangeTo,
        spentBy: person || undefined,
      }),
      getInventoryPartsList().catch(() => ({ success: false as const, data: null })),
    ])
    if (result.success && result.data) {
      setExpenses(result.data.expenses)
      setTotal(result.data.total)
      setSpentByOptions(result.data.spentByOptions ?? [])
    } else {
      toast.error(result.error ?? t('failed'))
    }
    if (purchasesResult.success && purchasesResult.data) {
      setPurchases(purchasesResult.data.purchases as PurchaseRow[])
      setPurchasesTotal(purchasesResult.data.total)
    } else {
      toast.error(purchasesResult.error ?? t('failed'))
    }
    if (inventoryResult.success && inventoryResult.data) {
      setInventoryOptions(
        inventoryResult.data.map((part) => ({
          id: part.id,
          name: part.name,
          partNumber: part.partNumber,
          category: part.category,
          unit: part.unit,
          quantity: part.quantity,
          unitCost: part.unitCost,
        }))
      )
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
      void loadRange(from, to, spentByFilter)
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
      void loadRange(rangeFrom, rangeTo, spentByFilter)
    })
  }
  const openCreate = (kind: 'operating' | 'purchase' = 'operating') => {
    resetForm()
    setDialogKind(kind)
    if (kind === 'purchase') setPurchaseItems([emptyPurchaseItem()])
    setOpen(true)
  }

  const openPdf = async () => {
    if (pdfLoading) return
    setPdfLoading(true)
    try {
      const pdfParams = new URLSearchParams({ from, to })
      if (spentByFilter) pdfParams.set('spentBy', spentByFilter)
      const response = await fetch(
        `/api/protected/reports/expenses-pdf?${pdfParams.toString()}`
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
    setDialogKind('operating')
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
    if (dialogKind === 'purchase' && !editing) {
      if (purchaseItems.length === 0) {
        toast.error(t('empty'))
        return
      }
      const missingName = purchaseItems.some(
        (item) => !item.inventoryPartId && !item.name.trim()
      )
      if (missingName) {
        toast.error(t('product'))
        return
      }
      const invalidItem = purchaseItems.some(
        (item) =>
          !Number.isFinite(Number(item.quantity)) ||
          Number(item.quantity) <= 0 ||
          !Number.isFinite(Number(item.unitCost)) ||
          Number(item.unitCost) < 0
      )
      if (invalidItem) {
        toast.error(t('invalidAmount'))
        return
      }
      startTransition(async () => {
        try {
          const result = await createInventoryPurchase({
            date,
            supplier,
            documentNumber,
            description,
            paymentMethod,
            spentBy,
            receiptUrl,
            costMode,
            items: purchaseItems.map((item) => ({
              inventoryPartId: item.inventoryPartId || null,
              name: item.name || null,
              partNumber: item.partNumber || null,
              category: item.category || null,
              unit: item.unit || null,
              quantity: Number(item.quantity),
              unitCost: Number(item.unitCost),
            })),
          })
          if (!result.success) {
            toast.error(result.error ?? t('failed'))
            return
          }
          toast.success(t('saved'))
          setOpen(false)
          resetForm()
          await loadRange(from, to, spentByFilter)
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('failed'))
        }
      })
      return
    }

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
      await loadRange(from, to, spentByFilter)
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
      await loadRange(from, to, spentByFilter)
    })
  }

  const isPurchase = dialogKind === 'purchase' && !editing

  const handleAddPersonSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = newPersonName.trim()
    if (!name) return
    startTransition(async () => {
      const saved = await createExpensePerson(name)
      if (!saved) return
      setNewPersonName('')
      toast.success(t('saved'))
    })
  }

  const handleRenamePerson = (person: ExpensePerson) => {
    const name = editingPersonName.trim()
    if (!name) return
    startTransition(async () => {
      const result = await renameExpensePerson({ id: person.id, name })
      if (!result.success || !result.data) {
        toast.error(result.error ?? t('failed'))
        return
      }
      const saved = result.data
      setPeople((current) =>
        current
          .map((item) => (item.id === person.id ? saved : item))
          .sort((a, b) => a.name.localeCompare(b.name))
      )
      setEditingPersonId(null)
      setEditingPersonName('')
      toast.success(t('saved'))
      await loadRange(from, to, spentByFilter)
    })
  }

  const handleDeletePerson = async (person: ExpensePerson) => {
    const ok = await confirm({
      title: t('editPerson'),
      description: t('deletePersonConfirm'),
      confirmLabel: tc('buttons.delete'),
      destructive: true,
    })
    if (!ok) return
    startTransition(async () => {
      const result = await deleteExpensePerson(person.id)
      if (!result.success) {
        toast.error(result.error ?? t('failed'))
        return
      }
      setPeople((current) => current.filter((item) => item.id !== person.id))
      toast.success(t('deleted'))
      await loadRange(from, to, spentByFilter)
    })
  }

  const handleVoidPurchase = async (purchase: PurchaseRow) => {
    const ok = await confirm({
      title: t('voidPurchase'),
      description: t('voidConfirm'),
      confirmLabel: t('voidPurchase'),
      destructive: true,
    })
    if (!ok) return
    startTransition(async () => {
      const result = await voidInventoryPurchase(purchase.id, 'Anulación desde gastos')
      if (!result.success) {
        toast.error(result.error ?? t('failed'))
        return
      }
      toast.success(t('voided'))
      await loadRange(from, to, spentByFilter)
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
        <div className="min-w-[190px] space-y-1">
          <Label htmlFor="expense-spent-by-filter">{t('spentBy')}</Label>
          <Select
            value={spentByFilter || 'all'}
            onValueChange={(value) => {
              const next = value === 'all' ? '' : value
              setSpentByFilter(next)
              setSelectedDay(null)
              startTransition(() => {
                void loadRange(from, to, next)
              })
            }}
          >
            <SelectTrigger id="expense-spent-by-filter" className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allPeople')}</SelectItem>
              {peopleNames.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button
          variant="outline"
          onClick={applyFilters}
          disabled={isPending}
        >
          {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {t('filter')}
        </Button>
        <Button
          variant="outline"
          onClick={() => setPeopleDialogOpen(true)}
          disabled={isPending}
        >
          <Users className="mr-2 h-4 w-4" />
          {t('people')}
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

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="bg-card flex items-center justify-between gap-3 rounded-xl border p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 text-primary ring-primary/15 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                {t('operatingTotal')}
              </p>
              <p className="text-muted-foreground text-xs">
                {formatDate(new Date(`${from}T12:00:00`))} —{' '}
                {formatDate(new Date(`${to}T12:00:00`))}
                {spentByFilter ? ` · ${spentByFilter}` : ''}
              </p>
            </div>
          </div>
          <p className="text-xl font-bold tabular-nums">{formatCurrency(total)}</p>
        </div>
        <div className="bg-card flex items-center justify-between gap-3 rounded-xl border p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-400 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                {t('purchaseTotal')}
              </p>
              <p className="text-muted-foreground text-xs">{t('inventoryTab')}</p>
            </div>
          </div>
          <p className="text-xl font-bold tabular-nums">{formatCurrency(purchasesTotal)}</p>
        </div>
        <div className="bg-card flex items-center justify-between gap-3 rounded-xl border p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                {t('totalDisbursed')}
              </p>
              <p className="text-muted-foreground text-xs">
                {t('operatingTotal')} + {t('purchaseTotal')}
              </p>
            </div>
          </div>
          <p className="text-xl font-bold tabular-nums">
            {formatCurrency(total + purchasesTotal)}
          </p>
        </div>
      </div>

      <AppCard
        className={view === 'list' ? undefined : 'hidden'}
        icon={Plus}
        title={t('title')}
        description={t('description')}
        badge={expenses.length || undefined}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={openPdf} disabled={pdfLoading}>
              {pdfLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              PDF
            </Button>
            <Button
              variant="outline"
              onClick={() => openCreate('purchase')}
              disabled={isPending}
            >
              <Package className="mr-2 h-4 w-4" />
              {t('inventoryTab')}
            </Button>
            <Button onClick={() => openCreate('operating')} disabled={isPending}>
              <Plus className="mr-2 h-4 w-4" />
              {t('add')}
            </Button>
          </div>
        }
        contentClassName="p-0"
      >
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
        icon={Package}
        title={t('purchaseTotal')}
        description={t('purchaseHelp')}
        badge={purchases.length || undefined}
        contentClassName="p-0"
      >
        {purchases.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <Table className="text-xs">
            <TableHeader sticky>
              <TableRow>
                <TableHead className="w-[110px]">{t('date')}</TableHead>
                <TableHead>{t('supplier')}</TableHead>
                <TableHead>{t('product')}</TableHead>
                <TableHead className="w-[130px]">{t('spentBy')}</TableHead>
                <TableHead className="w-[110px] text-right">{t('amount')}</TableHead>
                <TableHead className="w-[120px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {purchases.map((purchase) => (
                <TableRow key={purchase.id} className={purchase.status === 'voided' ? 'opacity-60' : ''}>
                  <TableCell className="font-mono text-[10px] text-muted-foreground">
                    {formatDate(purchase.date)}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium">
                      {purchase.supplier || '-'}
                      {purchase.documentNumber ? ` · ${purchase.documentNumber}` : ''}
                    </p>
                    {purchase.description && (
                      <p className="truncate text-[10px] text-muted-foreground">
                        {purchase.description}
                      </p>
                    )}
                    {purchase.status === 'voided' && purchase.voidReason && (
                      <p className="truncate text-[10px] text-destructive">
                        {purchase.voidReason}
                      </p>
                    )}
                    {purchase.receiptUrl && (
                      <a
                        href={purchase.receiptUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-muted-foreground hover:text-foreground mt-0.5 inline-flex items-center gap-1 text-[10px]"
                      >
                        <FileText className="h-3 w-3" />
                        {t('receipt')}
                      </a>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="space-y-0.5">
                      {purchase.items.map((item) => (
                        <p key={item.id} className="truncate text-[11px]">
                          {item.name} × {item.quantity} · {formatCurrency(item.unitCost)}
                        </p>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="truncate">{purchase.spentBy || '-'}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatCurrency(purchase.amount)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-2">
                      {purchase.status === 'voided' ? (
                        <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {t('voided')}
                        </span>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs text-destructive"
                          onClick={() => handleVoidPurchase(purchase)}
                          disabled={isPending}
                        >
                          {t('voidPurchase')}
                        </Button>
                      )}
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
            <Button onClick={() => openCreate('operating')} disabled={isPending}>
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
        <DialogContent className={isPurchase ? 'max-h-[90vh] overflow-y-auto sm:max-w-2xl' : 'sm:max-w-md'}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>
                {editing ? t('edit') : isPurchase ? t('inventoryTab') : t('add')}
              </DialogTitle>
            </DialogHeader>

            {!editing && (
              <div className="grid grid-cols-2 gap-2 rounded-lg border p-1">
                <Button
                  type="button"
                  size="sm"
                  variant={dialogKind === 'operating' ? 'default' : 'ghost'}
                  onClick={() => setDialogKind('operating')}
                >
                  {t('operatingTab')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={dialogKind === 'purchase' ? 'default' : 'ghost'}
                  onClick={() => {
                    setDialogKind('purchase')
                    if (purchaseItems.length === 0) {
                      setPurchaseItems([emptyPurchaseItem()])
                    }
                  }}
                >
                  {t('inventoryTab')}
                </Button>
              </div>
            )}

            {isPurchase && (
              <p className="rounded-md bg-sky-500/10 px-3 py-2 text-xs text-sky-700 dark:text-sky-300">
                {t('purchaseHelp')}
              </p>
            )}

            {!isPurchase && (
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
            )}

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
              {!isPurchase && (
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
              )}
              <div className={isPurchase ? 'col-span-2 space-y-2' : 'space-y-2'}>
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

            {isPurchase && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="purchase-supplier">{t('supplier')}</Label>
                    <Input
                      id="purchase-supplier"
                      value={supplier}
                      onChange={(event) => setSupplier(event.target.value)}
                      maxLength={160}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="purchase-document">{t('documentNumber')}</Label>
                    <Input
                      id="purchase-document"
                      value={documentNumber}
                      onChange={(event) => setDocumentNumber(event.target.value)}
                      maxLength={120}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>{t('costMode')}</Label>
                  <Select
                    value={costMode}
                    onValueChange={(value) =>
                      setCostMode(value as 'last' | 'average' | 'keep')
                    }
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="average">{t('costAverage')}</SelectItem>
                      <SelectItem value="last">{t('costLast')}</SelectItem>
                      <SelectItem value="keep">{t('costKeep')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>{t('product')}</Label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() =>
                        setPurchaseItems((current) => [...current, emptyPurchaseItem()])
                      }
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" />
                      {t('addItem')}
                    </Button>
                  </div>
                  <div className="space-y-2 rounded-lg border p-2">
                    {purchaseItems.map((item, index) => {
                      const lineTotal =
                        (Number(item.quantity) || 0) * (Number(item.unitCost) || 0)
                      return (
                        <div key={index} className="space-y-2 rounded-md border p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-muted-foreground">
                              {t('product')} {index + 1}
                            </span>
                            {purchaseItems.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                onClick={() =>
                                  setPurchaseItems((current) =>
                                    current.filter((_, i) => i !== index)
                                  )
                                }
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                          <Select
                            value={item.inventoryPartId || '__new__'}
                            onValueChange={(value) =>
                              selectPurchaseItemPart(
                                index,
                                value === '__new__' ? '' : value
                              )
                            }
                          >
                            <SelectTrigger className="h-9 w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__new__">{t('newProduct')}</SelectItem>
                              {inventoryOptions.map((part) => (
                                <SelectItem key={part.id} value={part.id}>
                                  {part.name}
                                  {part.partNumber ? ` · ${part.partNumber}` : ''} (
                                  {part.quantity} {part.unit || ''})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {!item.inventoryPartId && (
                            <div className="grid grid-cols-2 gap-2">
                              <Input
                                placeholder={t('product')}
                                value={item.name}
                                onChange={(event) =>
                                  updatePurchaseItem(index, { name: event.target.value })
                                }
                                className="h-9"
                              />
                              <Input
                                placeholder="N° parte"
                                value={item.partNumber}
                                onChange={(event) =>
                                  updatePurchaseItem(index, { partNumber: event.target.value })
                                }
                                className="h-9"
                              />
                              <Input
                                placeholder={t('category')}
                                value={item.category}
                                onChange={(event) =>
                                  updatePurchaseItem(index, { category: event.target.value })
                                }
                                className="h-9"
                              />
                              <Input
                                placeholder="Unidad"
                                value={item.unit}
                                onChange={(event) =>
                                  updatePurchaseItem(index, { unit: event.target.value })
                                }
                                className="h-9"
                              />
                            </div>
                          )}
                          <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                            <div className="space-y-1">
                              <Label className="text-[11px]">{t('quantity')}</Label>
                              <Input
                                type="number"
                                min="0.001"
                                step="any"
                                value={item.quantity}
                                onChange={(event) =>
                                  updatePurchaseItem(index, { quantity: event.target.value })
                                }
                                className="h-9"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[11px]">{t('unitCost')}</Label>
                              <Input
                                type="number"
                                min="0"
                                step="any"
                                value={item.unitCost}
                                onChange={(event) =>
                                  updatePurchaseItem(index, { unitCost: event.target.value })
                                }
                                className="h-9"
                              />
                            </div>
                            <span className="pb-2 text-sm font-semibold tabular-nums">
                              {formatCurrency(lineTotal)}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <div className="flex items-center justify-between border-t pt-2">
                    <span className="text-sm font-medium">{t('total')}</span>
                    <span className="text-base font-bold tabular-nums">
                      {formatCurrency(purchaseDraftTotal)}
                    </span>
                  </div>
                </div>
              </>
            )}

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
              <ExpensePersonCombobox
                id="expense-spent-by"
                value={spentBy}
                people={peopleNames}
                onChange={setSpentBy}
                onCreate={createExpensePerson}
                placeholder={t('spentByPlaceholder')}
                disabled={isPending}
                className="h-9"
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

      <Dialog open={peopleDialogOpen} onOpenChange={setPeopleDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('people')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAddPersonSubmit} className="flex gap-2">
            <Input
              value={newPersonName}
              onChange={(event) => setNewPersonName(event.target.value)}
              placeholder={t('addPerson')}
              maxLength={120}
              disabled={isPending}
            />
            <Button type="submit" disabled={isPending || !newPersonName.trim()}>
              <Plus className="mr-1 h-4 w-4" />
              {t('addPerson')}
            </Button>
          </form>
          <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border p-2">
            {people.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                {t('spentByPlaceholder')}
              </p>
            ) : (
              people.map((person) => (
                <div
                  key={person.id}
                  className="flex items-center gap-2 rounded px-1.5 py-1.5 text-sm hover:bg-muted/50"
                >
                  {editingPersonId === person.id ? (
                    <>
                      <Input
                        value={editingPersonName}
                        onChange={(event) => setEditingPersonName(event.target.value)}
                        className="h-8"
                        maxLength={120}
                        disabled={isPending}
                      />
                      <Button
                        type="button"
                        size="sm"
                        className="h-8"
                        disabled={isPending || !editingPersonName.trim()}
                        onClick={() => handleRenamePerson(person)}
                      >
                        {tc('buttons.save')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8"
                        onClick={() => {
                          setEditingPersonId(null)
                          setEditingPersonName('')
                        }}
                      >
                        {tc('buttons.cancel')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1 truncate">{person.name}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => {
                          setEditingPersonId(person.id)
                          setEditingPersonName(person.name)
                        }}
                        disabled={isPending}
                        aria-label={t('editPerson')}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => void handleDeletePerson(person)}
                        disabled={isPending}
                        aria-label={tc('buttons.delete')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPeopleDialogOpen(false)}>
              {tc('shared.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}













