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
  amount: number
}

export interface PlanillaBuildOptions {
  configuredRecipients: string[]
  unassignedLabel: string
  money: (value: number) => string
  date: (isoDate: string) => string
  dayLabel: (isoDate: string) => string
  statusLabel: (tone: PlanillaStatusTone) => string
  /** Business expenses in the same window; they reduce net utility. */
  expensesTotal?: number
  expenses?: PlanillaExpense[]
}

export interface PlanillaTotals {
  pm: string
  utility: string
  amount: string
  paid: string
  credit: string
  payments: string[]
  expenses: string
  routeExpenses: string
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
  let totalPm = 0
  let totalLabor = 0
  let totalCharged = 0
  let totalPaid = 0
  let totalCredit = 0

  for (const job of sortedJobs) {
    const visibleParts = job.parts.filter((part) => part.showInPdf !== false)
    const partsPrice = visibleParts.reduce((sum, part) => sum + part.total, 0)
    const partsCost = visibleParts.reduce(
      (sum, part) => sum + part.unitCost * part.quantity,
      0
    )
    const laborAmount = job.laborAmount
    const charged = laborAmount + partsPrice
    const paid = job.paid
    const credit = Math.max(0, charged - paid)
    const tone = planillaStatusTone(charged, paid)
    const rowUtility = laborAmount + partsPrice - partsCost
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

    const materialExpenseItems = visibleParts
      .map((part) => {
        const cost = part.unitCost * part.quantity
        return {
          label: `Material · ${part.name}${part.partNumber ? ` · ${part.partNumber}` : ''} ×${formatQuantity(part.quantity)}`,
          amount: options.money(cost),
          cost,
        }
      })
      .filter((item) => item.cost > 0)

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
                `${part.name}${part.partNumber ? ` · ${part.partNumber}` : ''} ×${formatQuantity(part.quantity)}`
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
      expenses: materialExpenseItems
        .map((item) => `${item.label} — ${item.amount}`)
        .join('\n'),
      expenseItems: materialExpenseItems.length
        ? materialExpenseItems.map((item) => ({ label: item.label, amount: item.amount }))
        : undefined,
      expenseAmount: partsCost > 0 ? options.money(partsCost) : '',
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
    totalPaid += paid
    totalCredit += credit
    recipients.forEach((recipient, index) => {
      totalPayments[index] += paymentMap.get(recipient) ?? 0
    })
    day.rows.push(row)
  }

  const expensesByDay = new Map<string, PlanillaExpense[]>()
  for (const expense of options.expenses ?? []) {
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
    const detail = dayExpenses
      .map((expense, index) => {
        const category = expense.category?.trim() || options.unassignedLabel
        const description = expense.description ? ` · ${expense.description}` : ''
        return `${index + 1}. ${category}${description} — ${options.money(expense.amount)}`
      })
      .join('\n')
    const dayExpenseTotal = dayExpenses.reduce((sum, expense) => sum + expense.amount, 0)
    const expenseItems = dayExpenses.map((expense, index) => {
      const category = expense.category?.trim() || options.unassignedLabel
      const description = expense.description ? ` · ${expense.description}` : ''
      return {
        label: `${index + 1}. ${category}${description}`,
        amount: options.money(expense.amount),
      }
    })
    const firstRow = day.rows[0]
    if (firstRow) {
      const existingText = firstRow.expenses
      firstRow.expenses = [existingText, detail].filter(Boolean).join('\n')
      firstRow.expenseItems = [...(firstRow.expenseItems ?? []), ...expenseItems]
      const rowCost = (rowCosts.get(firstRow) ?? 0) + dayExpenseTotal
      const rowUtility = (rowUtilities.get(firstRow) ?? 0) - dayExpenseTotal
      rowCosts.set(firstRow, rowCost)
      rowUtilities.set(firstRow, rowUtility)
      firstRow.expenseAmount = options.money(rowCost)
      firstRow.utility = options.money(rowUtility)
    } else {
      const row: ProfitPlanillaRow = {
        date: options.date(date),
        customer: '',
        detail: '',
        pu: '',
        materials: '',
        pm: '',
        utility: options.money(-dayExpenseTotal),
        orderNumber: '',
        amount: '',
        paid: '',
        credit: '',
        status: '',
        statusTone: 'pending',
        expenses: detail,
        expenseItems,
        expenseAmount: options.money(dayExpenseTotal),
        payments: recipients.map(() => ''),
      }
      rowCosts.set(row, dayExpenseTotal)
      rowUtilities.set(row, -dayExpenseTotal)
      day.rows.push(row)
    }
  }

  const totalGastos = [...rowCosts.values()].reduce((sum, value) => sum + value, 0)
  const totalUtility = [...rowUtilities.values()].reduce((sum, value) => sum + value, 0)
  const totalRouteExpenses = (options.expenses ?? []).reduce(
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
      expenses: options.money(totalGastos),
      routeExpenses: options.money(totalRouteExpenses),
      netUtility: options.money(totalUtility),
    },
  }
}









