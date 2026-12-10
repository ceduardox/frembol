import { getExpenses } from '@/features/expenses/Actions/expenseActions'
import { ExpensesClient } from './expenses-client'

export default async function ExpensesPage() {
  const now = new Date()
  const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const to = `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`

  const result = await getExpenses({ from, to })
  const data = result.success && result.data ? result.data : { expenses: [], total: 0 }

  return <ExpensesClient initialData={data} initialFrom={from} initialTo={to} />
}
