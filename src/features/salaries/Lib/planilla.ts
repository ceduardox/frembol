import { formatQuantity } from '@/lib/format-quantity'
import type { JobProfitRow } from '../Actions/profitActions'
import type {
  PlanillaStatusTone,
  ProfitPlanillaDay,
  ProfitPlanillaRow,
} from '../Pdf/ProfitPlanillaPdf'

export interface PlanillaExpense {
  date: string
  category: string
  description: string
  spentBy?: string
  amount: number
  kind?: 'operating' | 'inventory'
}

export interface PlanillaBuildOptions {
  configuredRecipients: string[]
  unassignedLabel: string
  money: (value: number) => string
  date: (isoDate: string) => string
  dayLabel: (isoDate: string) => string
  statusLabel: (tone: PlanillaStatusTone) => string
  /** Label for the dedicated row that lists a day's business expenses. */
  dayExpensesLabel?: string
  /** Business expenses in the same window; they reduce net utility. */
  expensesTotal?: number
  expenses?: PlanillaExpense[]
  /** Inventory purchases in the same window; cash-basis cost, not materials twice. */
  purchases?: PlanillaExpense[]
}

export interface PlanillaTotals {
  pm: string
  utility: string
  amount: string
  paid: string
  credit: string
  payments: string[]
  expenses: string
  materialsCost: string
  routeExpenses: string
  inventoryPurchases: string
  netUtility: string
}

export interface PlanillaModel {
  days: ProfitPlanillaDay[]
  recipients: string[]
  totals: PlanillaTotals
}

export function planillaStatusTone(amount: number, paid: number): PlanillaStatusTone {
  if (amount > 0 && paid >= amount - 0.005) return 'paid'
  if (paid > 0) return 'partial'
  return 'pending'
}

/**
 * The weekly sheet's rows, shared by the HTML screen and the PDF so both
 * read the same order and the same formula. A hidden part stays out of the
 * sheet and its material cost, exactly as it does on the customer document.
 */
export function buildPlanillaModel(
  jobs: JobProfitRow[],
  options: PlanillaBuildOptions
): PlanillaModel {
  const recipientNames = new Set(options.configuredRecipients)
  let hasUnassignedPayment = false
  for (const job of jobs) {
    for (const payment of job.payments) {
      if (payment.receivedBy) recipientNames.add(payment.receivedBy)
      else hasUnassignedPayment = true
    }
  }

  const recipients = [...recipientNames].sort((a, b) => a.localeCompare(b))
  if (hasUnassignedPayment) recipients.push(options.unassignedLabel)

  const sortedJobs = [...jobs].sort(
    (a, b) => a.date.localeCompare(b.date) || a.orderNumber.localeCompare(b.orderNumber)
  )
  const byDay = new Map<string, ProfitPlanillaDay>()
  const totalPayments = recipients.map(() => 0)
  const rowCosts = new Map<ProfitPlanillaRow, number>()
  const rowUtilities = new Map<ProfitPlanillaRow, number>()
  const dayCharged = new Map<string, number>()
  let totalPm = 0
  let totalLabor = 0
  let totalCharged = 0
  let totalPaid = 0
  let totalCredit = 0

  for (const job of sortedJobs) {
    const visibleParts = job.parts.filter((part) => part.showInPdf !== false)
    const partsPrice = visibleParts.reduce(
      (sum, part) => sum + (part.revenue ?? part.total),
      0
    )
    const partsCost = visibleParts.reduce(
      (sum, part) => sum + part.unitCost * part.quantity,
      0
    )
    const laborAmount = job.laborAmount
    const charged = laborAmount + partsPrice
    const paid = job.paid
    const credit = Math.max(0, charged - paid)
    const tone = planillaStatusTone(charged, paid)
    const rowUtility = laborAmount + partsPrice
    const paymentMap = new Map<string, number>()
    for (const payment of job.payments) {
      const key = payment.receivedBy || options.unassignedLabel
      paymentMap.set(key, (paymentMap.get(key) ?? 0) + payment.amount)
    }

    let day = byDay.get(job.date)
    if (!day) {
      day = {
        dateKey: job.date,
        dayLabel: options.dayLabel(job.date),
        dateLabel: options.date(job.date),
        rows: [],
      }
      byDay.set(job.date, day)
    }

    const row: ProfitPlanillaRow = {
      date: day.rows.length === 0 ? options.date(job.date) : '',
      customer: job.customer || '-',
      detail: job.labor.length
        ? job.labor.map((line) => line.description).filter(Boolean).join('\n')
        : job.title || '-',
      pu: options.money(laborAmount),
      materials: visibleParts.length
        ? visibleParts
            .map(
              (part) =>
                `${part.name}${part.partNumber ? ` · ${part.partNumber}` : ''} ×${formatQuantity(part.quantity)} — ${options.money(part.unitCost * part.quantity)}`
            )
            .join('\n')
        : '',
      pm: visibleParts.length ? options.money(partsPrice) : '',
      utility: options.money(rowUtility),
      orderNumber: job.orderNumber,
      amount: options.money(charged),
      paid: paid > 0 ? options.money(paid) : '',
      credit: credit > 0 ? options.money(credit) : '',
      status: options.statusLabel(tone),
      statusTone: tone,
      // Material costs stay beside each item in the materials column; the
      // Gastos and Monto gasto columns belong to the day's expense row.
      expenses: '',
      expenseItems: undefined,
      expenseAmount: '',
      spentBy: '',
      payments: recipients.map((recipient) => {
        const value = paymentMap.get(recipient) ?? 0
        return value > 0 ? options.money(value) : ''
      }),
    }

    rowCosts.set(row, partsCost)
    rowUtilities.set(row, rowUtility)
    totalPm += partsPrice
    totalLabor += laborAmount
    totalCharged += charged
    dayCharged.set(job.date, (dayCharged.get(job.date) ?? 0) + charged)
    totalPaid += paid
    totalCredit += credit
    recipients.forEach((recipient, index) => {
      totalPayments[index] += paymentMap.get(recipient) ?? 0
    })
    day.rows.push(row)
  }

  const expensesByDay = new Map<string, PlanillaExpense[]>()
  const allExpenses: PlanillaExpense[] = [
    ...(options.expenses ?? []).map((expense) => ({
      ...expense,
      kind: expense.kind ?? ('operating' as const),
    })),
    ...(options.purchases ?? []).map((expense) => ({
      ...expense,
      kind: 'inventory' as const,
    })),
  ]
  for (const expense of allExpenses) {
    const key = expense.date.slice(0, 10)
    const list = expensesByDay.get(key)
    if (list) list.push(expense)
    else expensesByDay.set(key, [expense])
  }

  for (const [date, dayExpenses] of expensesByDay) {
    let day = byDay.get(date)
    if (!day) {
      day = {
        dateKey: date,
        dayLabel: options.dayLabel(date),
        dateLabel: options.date(date),
        rows: [],
      }
      byDay.set(date, day)
    }
    const expenseLabel = (expense: PlanillaExpense) => {
      const category = expense.category?.trim() || options.unassignedLabel
      const description = expense.description ? ` · ${expense.description}` : ''
      const spentBy = expense.spentBy?.trim() ? ` · ${expense.spentBy.trim()}` : ''
      return `${category}${description}${spentBy}`
    }
    const detail = dayExpenses
      .map(
        (expense, index) =>
          `${index + 1}. ${expenseLabel(expense)} — ${options.money(expense.amount)}`
      )
      .join('\n')
    const dayExpenseTotal = dayExpenses.reduce((sum, expense) => sum + expense.amount, 0)
    const expenseItems = dayExpenses.map((expense, index) => ({
      label: `${index + 1}. ${expenseLabel(expense)}`,
      amount: options.money(expense.amount),
    }))
    // The day's business expenses get their own row under the day's jobs, so
    // they are never mingled with a customer's material costs or utility. The
    // Monto trabajo column shows the day's total charged work on this row.
    const dayWorkTotal = dayCharged.get(date) ?? 0
    // This bottom row is the day's subtotal: it shows the day's net utility
    // (every job's utility minus the day's expenses). The totals map still
    // stores only the expense impact so summing rows does not double count.
    const dayJobsUtility = day.rows.reduce(
      (sum, dayRow) => sum + (rowUtilities.get(dayRow) ?? 0),
      0
    )
    const dayUtilityTotal = dayJobsUtility - dayExpenseTotal
    const row: ProfitPlanillaRow = {
      date: day.rows.length === 0 ? options.date(date) : '',
      customer: '',
      detail: options.dayExpensesLabel ?? '',
      pu: '',
      materials: '',
      pm: '',
      utility: options.money(dayUtilityTotal),
      orderNumber: '',
      amount: dayWorkTotal > 0 ? options.money(dayWorkTotal) : '',
      paid: '',
      credit: '',
      status: '',
      statusTone: 'pending',
      expenses: detail,
      expenseItems,
      expenseAmount: options.money(dayExpenseTotal),
      spentBy: [
        ...new Set(
          dayExpenses
            .map((expense) => expense.spentBy?.trim())
            .filter((name): name is string => Boolean(name))
        ),
      ].join(', '),
      isDayExpenses: true,
      payments: recipients.map(() => ''),
    }
    rowCosts.set(row, dayExpenseTotal)
    rowUtilities.set(row, -dayExpenseTotal)
    day.rows.push(row)
  }

  const totalGastos = [...rowCosts.values()].reduce((sum, value) => sum + value, 0)
  const totalUtility = [...rowUtilities.values()].reduce((sum, value) => sum + value, 0)
  const totalRouteExpenses = (options.expenses ?? []).reduce(
    (sum, expense) => sum + expense.amount,
    0
  )
  const totalInventoryPurchases = (options.purchases ?? []).reduce(
    (sum, expense) => sum + expense.amount,
    0
  )

  return {
    days: [...byDay.values()].sort((a, b) =>
      (a.dateKey ?? '').localeCompare(b.dateKey ?? '')
    ),
    recipients,
    totals: {
      pm: options.money(totalPm),
      utility: options.money(totalUtility),
      amount: options.money(totalCharged),
      paid: options.money(totalPaid),
      credit: options.money(totalCredit),
      payments: totalPayments.map((value) => (value > 0 ? options.money(value) : '')),
      expenses: options.money(totalRouteExpenses + totalInventoryPurchases),
      materialsCost: options.money(
        totalGastos - totalRouteExpenses - totalInventoryPurchases
      ),
      routeExpenses: options.money(totalRouteExpenses),
      inventoryPurchases: options.money(totalInventoryPurchases),
      netUtility: options.money(totalUtility),
    },
  }
}









