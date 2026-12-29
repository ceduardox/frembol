export type PurchaseItemRow = {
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

export type PurchasePaymentRow = {
  id: string
  amount: number
  date: string
  dateKey: string
  paymentMethod: string | null
  spentBy: string | null
  receiptUrl: string | null
  note: string | null
  voidedAt: string | null
  voidReason: string | null
  createdAt: string
}

export type PurchasePaymentStatus = 'pending' | 'partial' | 'paid' | 'voided'

export type PurchaseRow = {
  id: string
  kind: string
  status: string
  purchaseType: string
  date: string
  amount: number
  supplier: string | null
  supplierId: string | null
  documentNumber: string | null
  description: string | null
  paymentMethod: string | null
  spentBy: string | null
  receiptUrl: string | null
  dueDate: string | null
  dueDateKey: string | null
  paidAmount: number
  balance: number
  paymentStatus: PurchasePaymentStatus
  overdue: boolean
  voidReason: string | null
  voidedAt: string | null
  items: PurchaseItemRow[]
  payments: PurchasePaymentRow[]
}

export type SupplierRow = {
  id: string
  name: string
  phone: string | null
  email: string | null
  taxId: string | null
  notes: string | null
  isActive: boolean
  debt: number
  overdue: number
  openCount: number
}

export type PayablesData = {
  rows: PurchaseRow[]
  totals: { total: number; overdue: number; count: number }
  todayKey: string
  todayIso: string
}
