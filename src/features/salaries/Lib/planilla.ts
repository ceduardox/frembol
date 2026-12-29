import { formatQuantity } from '@/lib/format-quantity'
import type {
  JobProfitRow,
  ProfitCashFlowEvent,
  ProfitCashFlowType,
} from '../Actions/profitActions'

export type PlanillaStatusTone = 'pending' | 'partial' | 'paid'

export interface CashFlowRow {
  id: string
  type: ProfitCashFlowType
  typeLabel: string
  date: string
  orderNumber: string
  customer: string
  detail: string
  person: string
  method: string
  income: string
  expense: string
  net: string
  netTone: 'in' | 'out'
}

export interface CashFlowDay {
  dateKey: string
  dayLabel: string
  dateLabel: string
  rows: CashFlowRow[]
}

export interface CashFlowTotals {
  received: string
  operating: string
  inventory: string
  expenses: string
  net: string
  raw: {
    received: number
    operating: number
    inventory: number
    expenses: number
    net: number
  }
}

export interface CashFlowModel {
  days: CashFlowDay[]
  totals: CashFlowTotals
}

export interface CashFlowBuildOptions {
  unassignedLabel: string
  paymentLabel: string
  operatingLabel: string
  inventoryLabel: string
  categoryLabel?: (category: string) => string
  methodLabel?: (method: string | null) => string
  money: (value: number) => string
  date: (isoDate: string) => string
  dayLabel: (isoDate: string) => string
}

export function planillaStatusTone(documentTotal: number, paid: number): PlanillaStatusTone {
  if (documentTotal > 0 && paid >= documentTotal - 0.005) return 'paid'
  if (paid > 0) return 'partial'
  return 'pending'
}

const round = (value: number) => Math.round(value * 100) / 100

export function buildCashFlowModel(
  events: ProfitCashFlowEvent[],
  options: CashFlowBuildOptions
): CashFlowModel {
  const typeLabels: Record<ProfitCashFlowType, string> = {
    payment: options.paymentLabel,
    operating: options.operatingLabel,
    inventory: options.inventoryLabel,
  }
  const typeOrder: Record<ProfitCashFlowType, number> = {
    payment: 0,
    operating: 1,
    inventory: 2,
  }
  const categories = options.categoryLabel ?? ((value: string) => value)
  const methods = options.methodLabel ?? ((value: string | null) => value ?? '')
  const sorted = [...events].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      typeOrder[a.type] - typeOrder[b.type] ||
      a.id.localeCompare(b.id)
  )

  const byDay = new Map<string, CashFlowDay>()
  const totals = { received: 0, operating: 0, inventory: 0, expenses: 0, net: 0 }

  for (const event of sorted) {
    const category = event.category ? categories(event.category) : ''
    const items = event.items
      .map((item) => `${item.name} ×${formatQuantity(item.quantity)}`)
      .join(', ')
    const detail =
      event.type === 'payment'
        ? event.detail?.trim() || '-'
        : event.type === 'inventory'
          ? [
              event.detail?.trim().startsWith('Abono') ? event.detail.trim() : '',
              event.supplier,
              event.documentNumber,
              items || (event.detail?.trim().startsWith('Abono') ? '' : event.detail),
            ]
              .filter(Boolean)
              .join(' · ') || '-'
          : [category, event.detail?.trim()].filter(Boolean).join(' · ') || '-'
    const method = event.paymentMethod ? methods(event.paymentMethod) : '-'
    const isIncome = event.type === 'payment'
    const row: CashFlowRow = {
      id: event.id,
      type: event.type,
      typeLabel: typeLabels[event.type],
      date: options.date(event.date),
      orderNumber: event.orderNumber ?? '',
      customer: event.customer || '',
      detail,
      person: event.person?.trim() || options.unassignedLabel,
      method: method || '-',
      income: isIncome ? options.money(event.amount) : '',
      expense: isIncome ? '' : options.money(event.amount),
      net: isIncome ? options.money(event.amount) : options.money(-event.amount),
      netTone: isIncome ? 'in' : 'out',
    }

    let day = byDay.get(event.date)
    if (!day) {
      day = {
        dateKey: event.date,
        dayLabel: options.dayLabel(event.date),
        dateLabel: options.date(event.date),
        rows: [],
      }
      byDay.set(event.date, day)
    }
    day.rows.push(row)

    if (isIncome) {
      totals.received += event.amount
    } else if (event.type === 'inventory') {
      totals.inventory += event.amount
    } else {
      totals.operating += event.amount
    }
  }

  totals.received = round(totals.received)
  totals.operating = round(totals.operating)
  totals.inventory = round(totals.inventory)
  totals.expenses = round(totals.operating + totals.inventory)
  totals.net = round(totals.received - totals.expenses)

  return {
    days: [...byDay.values()].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    totals: {
      received: options.money(totals.received),
      operating: options.money(totals.operating),
      inventory: options.money(totals.inventory),
      expenses: options.money(totals.expenses),
      net: options.money(totals.net),
      raw: totals,
    },
  }
}

export interface JobReferentialRow {
  id: string
  dateKey: string
  date: string
  orderNumber: string
  customer: string
  vehicle: string
  labor: string
  partsCharged: string
  materialsCost: string
  utility: string
  paid: string
  credit: string
  status: string
  statusTone: PlanillaStatusTone
  materials: string
  manuallyPaid: boolean
  manualPaidMemo: string
}

export interface JobReferentialTotals {
  labor: string
  partsCharged: string
  materialsCost: string
  utility: string
  paid: string
  credit: string
}

export interface JobReferentialModel {
  rows: JobReferentialRow[]
  totals: JobReferentialTotals
}

export interface JobReferentialOptions {
  money: (value: number) => string
  date: (isoDate: string) => string
  statusLabel: (tone: PlanillaStatusTone) => string
  manualPaidMemo: string
}

export function buildJobReferentialModel(
  jobs: JobProfitRow[],
  options: JobReferentialOptions
): JobReferentialModel {
  const totals = {
    labor: 0,
    partsCharged: 0,
    materialsCost: 0,
    utility: 0,
    paid: 0,
    credit: 0,
  }

  const rows: JobReferentialRow[] = jobs.map((job) => {
    const partsCharged = Math.max(0, job.workAmount - job.laborAmount)
    const materialsCost = job.parts.reduce(
      (sum, part) => sum + part.unitCost * part.quantity,
      0
    )
    const utility = job.workAmount - materialsCost
    const documentTotal = job.documentTotal ?? job.workAmount
    const credit = Math.max(0, documentTotal - job.paid)
    const tone = planillaStatusTone(documentTotal, job.paid)

    totals.labor += job.laborAmount
    totals.partsCharged += partsCharged
    totals.materialsCost += materialsCost
    totals.utility += utility
    totals.paid += job.paid
    totals.credit += credit

    return {
      id: job.id,
      dateKey: job.date,
      date: options.date(job.date),
      orderNumber: job.orderNumber,
      customer: job.customer || '-',
      vehicle: job.vehicle || '',
      labor: options.money(job.laborAmount),
      partsCharged: options.money(partsCharged),
      materialsCost: options.money(materialsCost),
      utility: options.money(utility),
      paid: job.paid > 0 ? options.money(job.paid) : options.money(0),
      credit: options.money(credit),
      status: options.statusLabel(tone),
      statusTone: tone,
      materials: job.parts.length
        ? job.parts
            .map(
              (part) =>
                `${part.name}${part.partNumber ? ` · ${part.partNumber}` : ''} ×${formatQuantity(part.quantity)}`
            )
            .join('\n')
        : '',
      manuallyPaid: Boolean(job.manuallyPaid),
      manualPaidMemo: job.manuallyPaid ? options.manualPaidMemo : '',
    }
  })

  return {
    rows,
    totals: {
      labor: options.money(totals.labor),
      partsCharged: options.money(totals.partsCharged),
      materialsCost: options.money(totals.materialsCost),
      utility: options.money(totals.utility),
      paid: options.money(totals.paid),
      credit: options.money(totals.credit),
    },
  }
}
