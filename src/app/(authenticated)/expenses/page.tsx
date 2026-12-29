import { getExpenses } from '@/features/expenses/Actions/expenseActions'
import { getExpensePeople } from '@/features/expenses/Actions/expensePersonActions'
import { getInventoryPurchases } from '@/features/expenses/Actions/purchaseActions'
import { getInventoryPartsList } from '@/features/inventory/Actions/inventoryActions'
import { PageHeader } from '@/components/page-header'
import { ExpensesClient } from './expenses-client'

export default async function ExpensesPage() {
  const now = new Date()
  const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const to = `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`

  const [result, purchasesResult, inventoryResult, peopleResult] = await Promise.all([
    getExpenses({ from, to }),
    getInventoryPurchases({ from, to }),
    getInventoryPartsList().catch(() => ({ success: false as const, data: null })),
    getExpensePeople().catch(() => ({ success: false as const, data: null })),
  ])
  const initialPeople =
    peopleResult.success && peopleResult.data
      ? peopleResult.data.map((person) => ({ id: person.id, name: person.name }))
      : []
  const data =
    result.success && result.data
      ? result.data
      : { expenses: [], total: 0, spentByOptions: [] }
  const purchasesData =
    purchasesResult.success && purchasesResult.data
      ? purchasesResult.data
      : { purchases: [], total: 0 }
  const inventoryParts =
    inventoryResult.success && inventoryResult.data
      ? inventoryResult.data.map((part) => ({
          id: part.id,
          name: part.name,
          partNumber: part.partNumber,
          category: part.category,
          unit: part.unit,
          quantity: part.quantity,
          unitCost: part.unitCost,
        }))
      : []

  return (
    <>
      <PageHeader />
      <div className="flex flex-1 flex-col gap-4 p-4">
        <ExpensesClient
          initialData={data}
          initialPurchases={purchasesData}
          inventoryParts={inventoryParts}
          initialPeople={initialPeople}
          initialFrom={from}
          initialTo={to}
        />
      </div>
    </>
  )
}


