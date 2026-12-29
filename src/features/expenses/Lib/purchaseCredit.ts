import { zonedDayKey } from '@/lib/timezone'

export type PurchasePaymentStatus = 'pending' | 'partial' | 'paid' | 'voided'

export interface PurchasePaymentLike {
  amount: number
  voidedAt?: Date | string | null
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function toCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100)
}

export function normalizeSupplierName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function activePaymentsTotal(payments: PurchasePaymentLike[]): number {
  return roundMoney(
    payments.reduce((sum, payment) => {
      if (payment.voidedAt) return sum
      return sum + payment.amount
    }, 0)
  )
}

export function purchasePaymentState(input: {
  amount: number
  status?: string
  purchaseType?: string
  dueDate?: Date | string | null
  payments: PurchasePaymentLike[]
  timeZone: string
  reference?: Date
}): {
  paid: number
  balance: number
  status: PurchasePaymentStatus
  overdue: boolean
  dueDateKey: string | null
} {
  const total = roundMoney(input.amount)
  const paid = activePaymentsTotal(input.payments)
  const balance = roundMoney(Math.max(0, total - paid))
  const dueDateKey = input.dueDate ? zonedDayKey(new Date(input.dueDate), input.timeZone) : null
  if (input.status === 'voided') {
    return { paid, balance: 0, status: 'voided', overdue: false, dueDateKey }
  }
  const status: PurchasePaymentStatus =
    toCents(paid) >= toCents(total)
      ? 'paid'
      : toCents(paid) > 0
        ? 'partial'
        : 'pending'
  const todayKey = zonedDayKey(input.reference ?? new Date(), input.timeZone)
  const overdue =
    balance > 0.005 && dueDateKey !== null && dueDateKey < todayKey
  return { paid, balance, status, overdue, dueDateKey }
}

export function isCashPurchase(purchaseType?: string | null): boolean {
  return (purchaseType ?? 'cash') === 'cash'
}
