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
  Store,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { AppCard } from '@/components/app-card'
import { Badge } from '@/components/ui/badge'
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
  getInventoryPurchaseById,
  getInventoryPurchases,
  getPayables,
  voidInventoryPurchase,
} from '@/features/expenses/Actions/purchaseActions'
import {
  addSupplier,
  getSuppliers,
  setSupplierActive,
  updateSupplier,
} from '@/features/expenses/Actions/supplierActions'
import {
  getInventoryCategories,
  getInventoryPartsList,
} from '@/features/inventory/Actions/inventoryActions'
import { PartCategoryCombobox } from '@/features/inventory/Components/PartCategoryCombobox'
import {
  addExpensePerson,
  deleteExpensePerson,
  renameExpensePerson,
} from '@/features/expenses/Actions/expensePersonActions'
import { ExpensePersonCombobox } from '@/features/expenses/Components/ExpensePersonCombobox'
import { ExpenseCategoryCombobox } from '@/features/expenses/Components/ExpenseCategoryCombobox'
import { ExpensePaymentMethodCombobox } from '@/features/expenses/Components/ExpensePaymentMethodCombobox'
import { SupplierCombobox } from '@/features/expenses/Components/SupplierCombobox'
import { PurchasePaymentsDialog } from '@/features/expenses/Components/PurchasePaymentsDialog'
import { EditPurchaseDialog } from '@/features/expenses/Components/EditPurchaseDialog'
import type {
  PayablesData,
  PurchaseRow,
  SupplierRow,
} from '@/features/expenses/Lib/purchaseTypes'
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

type ExpensePerson = { id: string; name: string }

type ExpensesTab = 'operating' | 'purchases' | 'payables' | 'calendar'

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
  initialSuppliers = [],
  initialPayables,
  inventoryParts,
  inventoryCategories = [],
  initialPeople = [],
  initialFrom,
  initialTo,
}: {
  initialData: ExpensesData
  initialPurchases: {
    purchases: PurchaseRow[]
    total: number
    paidTotal?: number
  }
  initialSuppliers?: SupplierRow[]
  initialPayables: PayablesData
  inventoryParts: InventoryOption[]
  inventoryCategories?: string[]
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
  const [tab, setTab] = useState<ExpensesTab>('operating')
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
  const [purchasesPaidTotal, setPurchasesPaidTotal] = useState(
    initialPurchases.paidTotal ?? 0
  )
  const [suppliers, setSuppliers] = useState<SupplierRow[]>(initialSuppliers)
  const [suppliersDialogOpen, setSuppliersDialogOpen] = useState(false)
  const [newSupplierName, setNewSupplierName] = useState('')
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null)
  const [editingSupplierName, setEditingSupplierName] = useState('')
  const [payables, setPayables] = useState<PayablesData>(initialPayables)
  const [paymentPurchase, setPaymentPurchase] = useState<PurchaseRow | null>(null)
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
  const [editPurchase, setEditPurchase] = useState<PurchaseRow | null>(null)
  const [editPurchaseDialogOpen, setEditPurchaseDialogOpen] = useState(false)
  const [inventoryOptions, setInventoryOptions] = useState(inventoryParts)
  const [inventoryCategoryOptions, setInventoryCategoryOptions] = useState(
    inventoryCategories
  )
  const [from, setFrom] = useState(initialFrom)
  const [to, setTo] = useState(initialTo)
  const [spentByFilter, setSpentByFilter] = useState('')
  const [dialogKind, setDialogKind] = useState<'operating' | 'purchase'>('operating')
  const [supplier, setSupplier] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [purchasePaymentType, setPurchasePaymentType] = useState<'cash' | 'credit'>('cash')
  const [dueDate, setDueDate] = useState('')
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
    setSupplierId('')
    setPurchasePaymentType('cash')
    setDueDate('')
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

  const createSupplier = async (name: string) => {
    const result = await addSupplier({ name })
    if (!result.success || !result.data) {
      toast.error(result.error ?? t('supplierSaveFailed'))
      return null
    }
    const saved = result.data
    await reloadSuppliers()
    return saved
  }

  const reloadSuppliers = async () => {
    const result = await getSuppliers().catch(() => ({ success: false as const, data: null }))
    if (result.success && result.data) setSuppliers(result.data as SupplierRow[])
  }

  const reloadPayables = async () => {
    const result = await getPayables().catch(() => ({ success: false as const, data: null }))
    if (result.success && result.data) setPayables(result.data as PayablesData)
  }

  const loadRange = async (
    rangeFrom: string,
    rangeTo: string,
    person: string = spentByFilter
  ) => {
    const [
      result,
      purchasesResult,
      inventoryResult,
      categoriesResult,
      payablesResult,
      suppliersResult,
    ] = await Promise.all([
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
      getInventoryCategories().catch(() => ({ success: false as const, data: null })),
      getPayables().catch(() => ({ success: false as const, data: null })),
      getSuppliers().catch(() => ({ success: false as const, data: null })),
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
      setPurchasesPaidTotal(purchasesResult.data.paidTotal ?? 0)
    } else {
      toast.error(purchasesResult.error ?? t('failed'))
    }
    if (payablesResult.success && payablesResult.data) {
      setPayables(payablesResult.data as PayablesData)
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
    if (categoriesResult.success && categoriesResult.data) {
      setInventoryCategoryOptions(categoriesResult.data)
    }
    if (suppliersResult.success && suppliersResult.data) {
      setSuppliers(suppliersResult.data as SupplierRow[])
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

  const openCreditPurchase = () => {
    resetForm()
    setDialogKind('purchase')
    setPurchasePaymentType('credit')
    setPurchaseItems([emptyPurchaseItem()])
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
      const selectedSupplier = suppliers.find((item) => item.id === supplierId)
      if (purchasePaymentType === 'credit' && !selectedSupplier && !supplier.trim()) {
        toast.error(t('supplierRequiredForCredit'))
        return
      }
      if (
        purchasePaymentType === 'credit' &&
        dueDate &&
        dueDate < date
      ) {
        toast.error(t('dueDateInvalid'))
        return
      }
      startTransition(async () => {
        try {
          const result = await createInventoryPurchase({
            date,
            paymentType: purchasePaymentType,
            dueDate: purchasePaymentType === 'credit' && dueDate ? dueDate : null,
            supplierId: supplierId || null,
            supplier: selectedSupplier?.name ?? supplier,
            documentNumber,
            description,
            paymentMethod: purchasePaymentType === 'cash' ? paymentMethod : undefined,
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
          toast.success(
            purchasePaymentType === 'credit' ? t('savedCreditPurchase') : t('saved')
          )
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

    if (editing) {
      const editingId = editing.id
      startTransition(async () => {
        const result = await updateExpense({
          id: editingId,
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
      return
    }

    startTransition(async () => {
      const result = await createExpense({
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

  const openPaymentDialog = (purchase: PurchaseRow) => {
    setPaymentPurchase(purchase)
    setPaymentDialogOpen(true)
  }

  const openEditPurchaseDialog = (purchase: PurchaseRow) => {
    setEditPurchase(purchase)
    setEditPurchaseDialogOpen(true)
  }

  const hasActivePayments = (purchase: PurchaseRow) =>
    (purchase.payments ?? []).some((payment) => !payment.voidedAt)

  const canVoidPurchase = (purchase: PurchaseRow) =>
    purchase.status === 'posted' &&
    (purchase.purchaseType === 'cash' || !hasActivePayments(purchase))

  const purchaseStatusLabel = (purchase: PurchaseRow) => {
    if (purchase.status === 'voided') return t('voided')
    if (purchase.paymentStatus === 'paid') return t('paid')
    if (purchase.overdue) return t('overdue')
    if (purchase.paymentStatus === 'partial') return t('partial')
    return t('pending')
  }

  const handleSaveSupplier = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = newSupplierName.trim()
    if (!name) return
    startTransition(async () => {
      const result = await addSupplier({ name })
      if (!result.success) {
        toast.error(result.error ?? t('supplierSaveFailed'))
        return
      }
      setNewSupplierName('')
      toast.success(t('supplierSaved'))
      await reloadSuppliers()
      await reloadPayables()
    })
  }

  const handleRenameSupplier = (supplier: SupplierRow) => {
    const name = editingSupplierName.trim()
    if (!name) return
    startTransition(async () => {
      const result = await updateSupplier({
        id: supplier.id,
        name,
        phone: supplier.phone,
        email: supplier.email,
        taxId: supplier.taxId,
        notes: supplier.notes,
      })
      if (!result.success) {
        toast.error(result.error ?? t('supplierSaveFailed'))
        return
      }
      setEditingSupplierId(null)
      setEditingSupplierName('')
      toast.success(t('supplierSaved'))
      await reloadSuppliers()
    })
  }

  const toggleSupplier = async (supplier: SupplierRow) => {
    startTransition(async () => {
      const result = await setSupplierActive({
        id: supplier.id,
        isActive: !supplier.isActive,
      })
      if (!result.success) {
        toast.error(result.error ?? t('supplierSaveFailed'))
        return
      }
      toast.success(supplier.isActive ? t('supplierDeactivated') : t('supplierReactivated'))
      await reloadSuppliers()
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
          onClick={() => setSuppliersDialogOpen(true)}
          disabled={isPending}
        >
          <Store className="mr-2 h-4 w-4" />
          {t('suppliers')}
        </Button>
        <Button
          variant="outline"
          onClick={() => setPeopleDialogOpen(true)}
          disabled={isPending}
        >
          <Users className="mr-2 h-4 w-4" />
          {t('people')}
        </Button>
        <Button
          variant="outline"
          onClick={() => openCreate('operating')}
          disabled={isPending}
        >
          <Plus className="mr-2 h-4 w-4" />
          {t('add')}
        </Button>
        <Button onClick={() => openCreate('purchase')} disabled={isPending}>
          <Package className="mr-2 h-4 w-4" />
          {t('inventoryTab')}
        </Button>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg border p-1">
        <Button
          type="button"
          variant={tab === 'operating' ? 'default' : 'ghost'}
          size="sm"
          className="h-8 gap-1.5"
          onClick={() => setTab('operating')}
        >
          <List className="h-3.5 w-3.5" />
          {t('operatingTab')}
        </Button>
        <Button
          type="button"
          variant={tab === 'purchases' ? 'default' : 'ghost'}
          size="sm"
          className="h-8 gap-1.5"
          onClick={() => setTab('purchases')}
        >
          <Package className="h-3.5 w-3.5" />
          {t('inventoryTab')}
        </Button>
        <Button
          type="button"
          variant={tab === 'payables' ? 'default' : 'ghost'}
          size="sm"
          className="h-8 gap-1.5"
          onClick={() => setTab('payables')}
        >
          <Wallet className="h-3.5 w-3.5" />
          {t('payablesTab')}
          {payables.totals.count > 0 ? ` (${payables.totals.count})` : ''}
        </Button>
        <Button
          type="button"
          variant={tab === 'calendar' ? 'default' : 'ghost'}
          size="sm"
          className="h-8 gap-1.5"
          onClick={() => setTab('calendar')}
        >
          <CalendarDays className="h-3.5 w-3.5" />
          {t('calendarView')}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
        <ExpenseStatCard
          icon={Wallet}
          tone="primary"
          label={t('operatingTotal')}
          value={formatCurrency(total)}
          hint={`${formatDate(new Date(`${from}T12:00:00`))} - ${formatDate(new Date(`${to}T12:00:00`))}${spentByFilter ? ` · ${spentByFilter}` : ''}`}
        />
        <ExpenseStatCard
          icon={Package}
          tone="sky"
          label={t('purchaseTotal')}
          value={formatCurrency(purchasesTotal)}
          hint={t('inventoryTab')}
        />
        <ExpenseStatCard
          icon={Wallet}
          tone="emerald"
          label={t('totalDisbursed')}
          value={formatCurrency(total + purchasesPaidTotal)}
          hint={`${t('operatingTotal')} + ${t('paidPurchases')}`}
        />
        <ExpenseStatCard
          icon={Wallet}
          tone="emerald"
          label={t('paidPurchases')}
          value={formatCurrency(purchasesPaidTotal)}
          hint={t('inventoryTab')}
        />
        <ExpenseStatCard
          icon={Wallet}
          tone={payables.totals.overdue > 0.005 ? 'rose' : 'amber'}
          label={t('payable')}
          value={formatCurrency(payables.totals.total)}
          hint={`${t('payablesDescription', { count: payables.totals.count })}${payables.totals.overdue > 0.005 ? ` · ${t('overdue')}: ${formatCurrency(payables.totals.overdue)}` : ''}`}
        />
      </div>

      <AppCard
        className={tab === 'operating' ? undefined : 'hidden'}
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
          </div>
        }
        contentClassName="p-0"
      >
        {expenses.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <>
          <div className="hidden lg:block">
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
          </div>
          <div className="space-y-3 p-3 lg:hidden">
            {expenses.map((expense) => (
              <div
                key={expense.id}
                className="from-sky-500/[0.07] to-card space-y-3 rounded-2xl border border-sky-500/25 bg-gradient-to-br p-3.5 shadow-sm ring-1 ring-sky-500/10"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {expense.description || categoryLabel(expense.category)}
                    </p>
                    <p className="text-muted-foreground text-[11px]">
                      {categoryLabel(expense.category)} · {formatDate(expense.date)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-bold tabular-nums">
                    {formatCurrency(expense.amount)}
                  </p>
                </div>
                <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                  {expense.paymentMethod && (
                    <span>{paymentMethodLabel(expense.paymentMethod)}</span>
                  )}
                  {expense.spentBy && <span>{expense.spentBy}</span>}
                  {expense.receiptUrl && (
                    <a
                      href={expense.receiptUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary inline-flex items-center gap-1"
                    >
                      <FileText className="h-3 w-3" />
                      {t('receipt')}
                    </a>
                  )}
                </div>
                <div className="flex justify-end gap-2 border-t pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => openEdit(expense)}
                    disabled={isPending}
                  >
                    <Pencil className="mr-1 h-3.5 w-3.5" />
                    {tc('buttons.edit')}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive h-8"
                    onClick={() => handleDelete(expense)}
                    disabled={isPending}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    {tc('buttons.delete')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
          </>
        )}
      </AppCard>

      <AppCard
        className={tab === 'purchases' ? undefined : 'hidden'}
        icon={Package}
        title={t('purchaseTotal')}
        description={t('purchaseHelp')}
        badge={purchases.length || undefined}
        contentClassName="p-0"
      >
        {purchases.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <>
          <div className="hidden lg:block">
          <Table className="text-xs">
            <TableHeader sticky>
              <TableRow>
                <TableHead className="w-[105px]">{t('date')}</TableHead>
                <TableHead>{t('supplier')}</TableHead>
                <TableHead>{t('product')}</TableHead>
                <TableHead className="w-[100px] text-right">{t('total')}</TableHead>
                <TableHead className="w-[90px] text-right">{t('paid')}</TableHead>
                <TableHead className="w-[90px] text-right">{t('balance')}</TableHead>
                <TableHead className="w-[120px]">{t('status')}</TableHead>
                <TableHead className="w-[200px]" />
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
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatCurrency(purchase.amount)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-emerald-700 dark:text-emerald-300">
                    {formatCurrency(purchase.paidAmount)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-right font-medium tabular-nums',
                      purchase.balance > 0.005 &&
                        'text-amber-700 dark:text-amber-300'
                    )}
                  >
                    {formatCurrency(purchase.balance)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant="outline" className="text-[10px]">
                        {purchase.purchaseType === 'credit'
                          ? t('purchaseCredit')
                          : t('purchaseCash')}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px]',
                          purchase.status === 'voided'
                            ? 'text-muted-foreground'
                            : purchase.paymentStatus === 'paid'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : purchase.overdue
                                ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                : purchase.paymentStatus === 'partial'
                                  ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                                  : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        )}
                      >
                        {purchaseStatusLabel(purchase)}
                      </Badge>
                      {purchase.dueDateKey && purchase.balance > 0.005 && (
                        <span className="text-muted-foreground text-[10px]">
                          {formatDate(purchase.dueDateKey)}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {purchase.status === 'posted' && purchase.balance > 0.005 && (
                        <Button
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => openPaymentDialog(purchase)}
                          disabled={isPending}
                        >
                          {t('registerPayment')}
                        </Button>
                      )}
                      {purchase.purchaseType === 'credit' && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          onClick={() => openPaymentDialog(purchase)}
                          disabled={isPending}
                        >
                          {t('viewPayments')}
                        </Button>
                      )}
                      {purchase.status === 'posted' && canVoidPurchase(purchase) && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive h-7 text-xs"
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
          </div>
          <div className="space-y-3 p-3 lg:hidden">
            {purchases.map((purchase) => (
              <div
                key={purchase.id}
                className={cn(
                  'space-y-3 rounded-2xl border p-3.5 shadow-sm ring-1 ring-sky-500/10',
                  purchase.status === 'voided'
                    ? 'bg-muted/30 border-border/60 opacity-65'
                    : purchase.paymentStatus === 'paid'
                      ? 'border-emerald-500/25 bg-emerald-500/[0.04]'
                      : purchase.overdue
                        ? 'border-rose-500/30 bg-rose-500/[0.05]'
                        : purchase.paymentStatus === 'partial'
                          ? 'border-sky-500/25 bg-sky-500/[0.04]'
                          : 'border-amber-500/25 bg-amber-500/[0.04]'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {purchase.supplier || '-'}
                    </p>
                    <p className="text-muted-foreground text-[11px]">
                      {formatDate(purchase.date)}
                      {purchase.documentNumber ? ` · ${purchase.documentNumber}` : ''}
                    </p>
                    {purchase.description && (
                      <p className="text-muted-foreground mt-0.5 line-clamp-2 text-[11px]">
                        {purchase.description}
                      </p>
                    )}
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      'shrink-0 text-[10px]',
                      purchase.status === 'voided'
                        ? 'text-muted-foreground'
                        : purchase.paymentStatus === 'paid'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : purchase.overdue
                            ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            : purchase.paymentStatus === 'partial'
                              ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                              : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    )}
                  >
                    {purchaseStatusLabel(purchase)}
                  </Badge>
                </div>

                <div className="space-y-1 rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-2.5 text-[11px]">
                  {purchase.items.map((item) => (
                    <p key={item.id} className="flex justify-between gap-2">
                      <span className="truncate">
                        {item.name} × {item.quantity}
                      </span>
                      <span className="text-muted-foreground shrink-0 tabular-nums">
                        {formatCurrency(item.unitCost * item.quantity)}
                      </span>
                    </p>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-2 text-center text-xs">
                  <div>
                    <p className="text-muted-foreground text-[10px] uppercase">
                      {t('total')}
                    </p>
                    <p className="font-semibold tabular-nums">
                      {formatCurrency(purchase.amount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-[10px] uppercase">
                      {t('paid')}
                    </p>
                    <p className="font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                      {formatCurrency(purchase.paidAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-[10px] uppercase">
                      {t('balance')}
                    </p>
                    <p className="font-bold text-amber-700 tabular-nums dark:text-amber-300">
                      {formatCurrency(purchase.balance)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="text-[10px]">
                    {purchase.purchaseType === 'credit'
                      ? t('purchaseCredit')
                      : t('purchaseCash')}
                  </Badge>
                  {purchase.dueDateKey && purchase.balance > 0.005 && (
                    <span className="text-muted-foreground text-[10px]">
                      {t('dueDate')}: {formatDate(purchase.dueDateKey)}
                    </span>
                  )}
                  {purchase.status === 'voided' && purchase.voidReason && (
                    <span className="text-destructive text-[10px]">
                      {purchase.voidReason}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 border-t pt-2">
                  {purchase.status === 'posted' && purchase.balance > 0.005 && (
                    <Button
                      size="sm"
                      className="h-8 flex-1 text-xs"
                      onClick={() => openPaymentDialog(purchase)}
                      disabled={isPending}
                    >
                      {t('registerPayment')}
                    </Button>
                  )}
                  {purchase.purchaseType === 'credit' && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => openEditPurchaseDialog(purchase)}
                        disabled={isPending}
                        aria-label={t('editPurchase')}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => openPaymentDialog(purchase)}
                        disabled={isPending}
                      >
                        {t('viewPayments')}
                      </Button>
                    </>
                  )}
                  {purchase.status === 'posted' && canVoidPurchase(purchase) && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive h-8 text-xs"
                      onClick={() => handleVoidPurchase(purchase)}
                      disabled={isPending}
                    >
                      {t('voidPurchase')}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
          </>
        )}
      </AppCard>

      <AppCard
        className={tab === 'payables' ? undefined : 'hidden'}
        icon={Wallet}
        title={t('payablesTab')}
        description={t('payablesAllDates')}
        badge={payables.totals.count || undefined}
        action={
          <Button variant="outline" onClick={openCreditPurchase} disabled={isPending}>
            <Plus className="mr-2 h-4 w-4" />
            {t('newCreditPurchase')}
          </Button>
        }
        contentClassName="p-0"
      >
        {payables.rows.length === 0 ? (
          <p className="text-muted-foreground py-10 text-center text-sm">
            {t('payablesEmpty')}
          </p>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <Table className="text-xs">
                <TableHeader sticky>
                  <TableRow>
                    <TableHead className="w-[115px]">{t('dueDate')}</TableHead>
                    <TableHead>{t('supplier')}</TableHead>
                    <TableHead>{t('product')}</TableHead>
                    <TableHead className="w-[100px] text-right">{t('total')}</TableHead>
                    <TableHead className="w-[90px] text-right">{t('paid')}</TableHead>
                    <TableHead className="w-[100px] text-right">{t('balance')}</TableHead>
                    <TableHead className="w-[105px]">{t('status')}</TableHead>
                    <TableHead className="w-[130px]" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payables.rows.map((purchase) => (
                    <TableRow key={purchase.id}>
                      <TableCell className="text-[11px]">
                        {purchase.dueDateKey ? (
                          <span
                            className={cn(
                              'font-medium',
                              purchase.overdue &&
                                'text-rose-600 dark:text-rose-400'
                            )}
                          >
                            {formatDate(purchase.dueDateKey)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            {t('noDueDate')}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium">{purchase.supplier || '-'}</p>
                        <p className="text-muted-foreground text-[10px]">
                          {[purchase.documentNumber, purchase.description]
                            .filter(Boolean)
                            .join(' · ') || '-'}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-0.5">
                          {purchase.items.map((item) => (
                            <p key={item.id} className="truncate text-[11px]">
                              {item.name} × {item.quantity}
                            </p>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(purchase.amount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-emerald-700 dark:text-emerald-300">
                        {formatCurrency(purchase.paidAmount)}
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums text-amber-700 dark:text-amber-300">
                        {formatCurrency(purchase.balance)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px]',
                            purchase.overdue
                              ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              : purchase.paymentStatus === 'partial'
                                ? 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                                : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          )}
                        >
                          {purchaseStatusLabel(purchase)}
                        </Badge>
                        {purchase.overdue && purchase.paymentStatus === 'partial' && (
                          <span className="text-muted-foreground ml-1 text-[10px]">
                            {t('partial')}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => openEditPurchaseDialog(purchase)}
                            disabled={isPending}
                            aria-label={t('editPurchase')}
                            title={t('editPurchase')}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => openPaymentDialog(purchase)}
                            disabled={isPending}
                          >
                            {t('registerPayment')}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="space-y-3 p-3 lg:hidden">
              {payables.rows.map((purchase) => (
                <div
                  key={purchase.id}
                  className={cn(
                    'space-y-3 rounded-2xl border p-3.5 shadow-sm ring-1 ring-sky-500/10',
                    purchase.overdue
                      ? 'border-rose-500/30 bg-rose-500/[0.05]'
                      : purchase.paymentStatus === 'partial'
                        ? 'border-sky-500/25 bg-sky-500/[0.04]'
                        : 'border-amber-500/25 bg-amber-500/[0.04]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {purchase.supplier || '-'}
                      </p>
                      <p className="text-muted-foreground text-[11px]">
                        {purchase.dueDateKey
                          ? formatDate(purchase.dueDateKey)
                          : t('noDueDate')}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px]',
                        purchase.overdue
                          ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                          : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      )}
                    >
                      {purchaseStatusLabel(purchase)}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-2 text-center text-xs">
                    <div>
                      <p className="text-muted-foreground text-[10px] uppercase">
                        {t('total')}
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatCurrency(purchase.amount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-[10px] uppercase">
                        {t('paid')}
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatCurrency(purchase.paidAmount)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground text-[10px] uppercase">
                        {t('balance')}
                      </p>
                      <p className="font-bold text-amber-700 tabular-nums dark:text-amber-300">
                        {formatCurrency(purchase.balance)}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2 border-t pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                      onClick={() => openEditPurchaseDialog(purchase)}
                      disabled={isPending}
                      aria-label={t('editPurchase')}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      className="flex-1"
                      size="sm"
                      onClick={() => openPaymentDialog(purchase)}
                      disabled={isPending}
                    >
                      {t('registerPayment')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </AppCard>

      <AppCard
        className={tab === 'calendar' ? undefined : 'hidden'}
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
              <>
                <p className="rounded-md bg-sky-500/10 px-3 py-2 text-xs text-sky-700 dark:text-sky-300">
                  {t('purchaseHelp')}
                </p>
                <div className="space-y-1.5">
                  <Label>{t('purchasePaymentType')}</Label>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border p-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={purchasePaymentType === 'cash' ? 'default' : 'ghost'}
                      onClick={() => setPurchasePaymentType('cash')}
                    >
                      {t('purchaseCash')}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={purchasePaymentType === 'credit' ? 'default' : 'ghost'}
                      onClick={() => setPurchasePaymentType('credit')}
                    >
                      {t('purchaseCredit')}
                    </Button>
                  </div>
                  {purchasePaymentType === 'credit' && (
                    <p className="text-muted-foreground text-[11px]">
                      {t('creditPurchaseHelp')}
                    </p>
                  )}
                </div>
              </>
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
                    <Label htmlFor="purchase-supplier">
                      {t('supplier')}
                      {purchasePaymentType === 'credit' ? ' *' : ''}
                    </Label>
                    <SupplierCombobox
                      id="purchase-supplier"
                      value={supplierId}
                      suppliers={suppliers.filter((item) => item.isActive)}
                      onChange={(value) => {
                        setSupplierId(value)
                        setSupplier(
                          suppliers.find((item) => item.id === value)?.name ?? ''
                        )
                      }}
                      onCreate={createSupplier}
                      placeholder={t('supplierPlaceholder')}
                      disabled={isPending}
                      className="h-9"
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
                {purchasePaymentType === 'credit' && (
                  <div className="space-y-2">
                    <Label htmlFor="purchase-due-date">{t('dueDate')}</Label>
                    <Input
                      id="purchase-due-date"
                      type="date"
                      value={dueDate}
                      min={date}
                      onChange={(event) => setDueDate(event.target.value)}
                      className="h-9"
                    />
                    <p className="text-muted-foreground text-[11px]">
                      {t('dueDateHint')}
                    </p>
                  </div>
                )}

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
                              <PartCategoryCombobox
                                value={item.category}
                                categories={[
                                  ...new Set(
                                    [...inventoryCategoryOptions, item.category].filter(Boolean)
                                  ),
                                ].sort((a, b) => a.localeCompare(b))}
                                onChange={(value) =>
                                  updatePurchaseItem(index, { category: value })
                                }
                                placeholder={t('category')}
                                disabled={isPending}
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

            {(!isPurchase || purchasePaymentType === 'cash') && (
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
            )}
            {isPurchase && purchasePaymentType === 'credit' && (
              <p className="text-muted-foreground rounded-md border px-3 py-2 text-[11px]">
                {t('creditPaymentNote')}
              </p>
            )}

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

      <Dialog open={suppliersDialogOpen} onOpenChange={setSuppliersDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('suppliers')}</DialogTitle>
            <p className="text-muted-foreground text-xs">{t('suppliersDescription')}</p>
          </DialogHeader>
          <form onSubmit={handleSaveSupplier} className="flex gap-2">
            <Input
              value={newSupplierName}
              onChange={(event) => setNewSupplierName(event.target.value)}
              placeholder={t('supplierNamePlaceholder')}
              maxLength={160}
              disabled={isPending}
            />
            <Button type="submit" disabled={isPending || !newSupplierName.trim()}>
              <Plus className="mr-1 h-4 w-4" />
              {t('addSupplier')}
            </Button>
          </form>
          <div className="max-h-80 space-y-1 overflow-y-auto rounded-md border p-2">
            {suppliers.length === 0 ? (
              <p className="text-muted-foreground py-4 text-center text-xs">
                {t('supplierEmpty')}
              </p>
            ) : (
              suppliers.map((supplier) => (
                <div
                  key={supplier.id}
                  className="hover:bg-muted/50 flex flex-wrap items-center gap-2 rounded px-1.5 py-1.5 text-sm"
                >
                  {editingSupplierId === supplier.id ? (
                    <>
                      <Input
                        value={editingSupplierName}
                        onChange={(event) => setEditingSupplierName(event.target.value)}
                        className="h-8 min-w-[140px] flex-1"
                        maxLength={160}
                        disabled={isPending}
                      />
                      <Button
                        type="button"
                        size="sm"
                        className="h-8"
                        disabled={isPending || !editingSupplierName.trim()}
                        onClick={() => handleRenameSupplier(supplier)}
                      >
                        {tc('buttons.save')}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8"
                        onClick={() => {
                          setEditingSupplierId(null)
                          setEditingSupplierName('')
                        }}
                      >
                        {tc('buttons.cancel')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 font-medium">
                          <span className="truncate">{supplier.name}</span>
                          {!supplier.isActive && (
                            <Badge variant="outline" className="text-[10px]">
                              {t('supplierInactive')}
                            </Badge>
                          )}
                        </p>
                        <p className="text-muted-foreground text-[11px]">
                          {supplier.debt > 0.005
                            ? `${t('supplierDebt')}: ${formatCurrency(supplier.debt)}${
                                supplier.overdue > 0.005
                                  ? ` · ${t('supplierOverdue', {
                                      amount: formatCurrency(supplier.overdue),
                                    })}`
                                  : ''
                              }`
                            : t('supplierNoDebt')}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => {
                          setEditingSupplierId(supplier.id)
                          setEditingSupplierName(supplier.name)
                        }}
                        disabled={isPending}
                        aria-label={t('editSupplier')}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => void toggleSupplier(supplier)}
                        disabled={isPending}
                      >
                        {supplier.isActive
                          ? t('supplierDeactivate')
                          : t('supplierReactivate')}
                      </Button>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSuppliersDialogOpen(false)}>
              {tc('shared.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EditPurchaseDialog
        open={editPurchaseDialogOpen}
        onOpenChange={(openState) => {
          setEditPurchaseDialogOpen(openState)
          if (!openState) setEditPurchase(null)
        }}
        purchase={editPurchase}
        suppliers={suppliers}
        people={peopleNames}
        onCreatePerson={createExpensePerson}
        onCreateSupplier={createSupplier}
        onSaved={async () => {
          await loadRange(from, to, spentByFilter)
          setEditPurchaseDialogOpen(false)
          setEditPurchase(null)
        }}
      />

      <PurchasePaymentsDialog
        open={paymentDialogOpen}
        onOpenChange={(openState) => {
          setPaymentDialogOpen(openState)
          if (!openState) setPaymentPurchase(null)
        }}
        purchase={paymentPurchase}
        people={peopleNames}
        onCreatePerson={createExpensePerson}
        onSaved={async () => {
          const currentId = paymentPurchase?.id
          await loadRange(from, to, spentByFilter)
          if (!currentId) return
          const result = await getInventoryPurchaseById(currentId)
          const refreshed =
            result.success && result.data
              ? (result.data as PurchaseRow)
              : undefined
          setPaymentPurchase(refreshed ?? null)
          if (!refreshed) setPaymentDialogOpen(false)
        }}
      />
    </div>
  )
}

type ExpenseStatTone = 'primary' | 'sky' | 'emerald' | 'amber' | 'rose'

const expenseStatTone: Record<ExpenseStatTone, string> = {
  primary: 'bg-primary/10 text-primary ring-primary/15',
  sky: 'bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-400',
  emerald:
    'bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400',
  amber:
    'bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400',
  rose: 'bg-rose-500/10 text-rose-600 ring-rose-500/20 dark:text-rose-400',
}

function ExpenseStatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'primary',
}: {
  icon: typeof Wallet
  label: string
  value: string
  hint?: string
  tone?: ExpenseStatTone
}) {
  return (
    <div className="bg-card relative min-w-0 overflow-hidden rounded-2xl border p-3.5 shadow-sm transition-colors hover:border-primary/30 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-muted-foreground line-clamp-2 text-[10px] leading-tight font-semibold tracking-wide uppercase sm:text-[11px]">
          {label}
        </p>
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 sm:h-9 sm:w-9',
            expenseStatTone[tone]
          )}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p
        className="mt-2 text-lg leading-tight font-bold break-words tabular-nums sm:text-2xl"
        title={value}
      >
        {value}
      </p>
      {hint && (
        <p
          className="text-muted-foreground mt-1 line-clamp-2 text-[10px] leading-snug sm:text-[11px]"
          title={hint}
        >
          {hint}
        </p>
      )}
    </div>
  )
}
