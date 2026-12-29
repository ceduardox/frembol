import { getExpenses } from '@/features/expenses/Actions/expenseActions'
import { getExpensePeople } from '@/features/expenses/Actions/expensePersonActions'
import {
  getInventoryPurchases,
  getPayables,
} from '@/features/expenses/Actions/purchaseActions'
import { getSuppliers } from '@/features/expenses/Actions/supplierActions'
import {
  getInventoryCategories,
  getInventoryPartsList,
} from '@/features/inventory/Actions/inventoryActions'
import { PageHeader } from '@/components/page-header'
import { ExpensesClient } from './expenses-client'
import type {
  PayablesData,
  PurchaseRow,
  SupplierRow,
} from '@/features/expenses/Lib/purchaseTypes'

export default async function ExpensesPage() {
  const now = new Date()
  const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const to = `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`

  const [
    result,
    purchasesResult,
    payablesResult,
    suppliersResult,
    inventoryResult,
    categoriesResult,
    peopleResult,
  ] = await Promise.all([
    getExpenses({ from, to }),
    getInventoryPurchases({ from, to }),
    getPayables().catch(() => ({ success: false as const, data: null })),
    getSuppliers().catch(() => ({ success: false as const, data: null })),
    getInventoryPartsList().catch(() => ({ success: false as const, data: null })),
    getInventoryCategories().catch(() => ({ success: false as const, data: null })),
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
      ? {
          purchases: purchasesResult.data.purchases as PurchaseRow[],
          total: purchasesResult.data.total,
          paidTotal: purchasesResult.data.paidTotal ?? 0,
        }
      : { purchases: [], total: 0, paidTotal: 0 }
  const initialSuppliers =
    suppliersResult.success && suppliersResult.data
      ? (suppliersResult.data as SupplierRow[])
      : []
  const initialPayables: PayablesData =
    payablesResult.success && payablesResult.data
      ? (payablesResult.data as PayablesData)
      : {
          rows: [],
          totals: { total: 0, overdue: 0, count: 0 },
          todayKey: to,
          todayIso: to,
        }
  const inventoryCategories =
    categoriesResult.success && categoriesResult.data ? categoriesResult.data : []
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
          initialSuppliers={initialSuppliers}
          initialPayables={initialPayables}
          inventoryParts={inventoryParts}
          inventoryCategories={inventoryCategories}
          initialPeople={initialPeople}
          initialFrom={from}
          initialTo={to}
        />
      </div>
    </>
  )
}
