import { describe, expect, it } from 'vitest'
import { buildPlanillaModel } from '@/features/salaries/Lib/planilla'
import type { JobProfitRow } from '@/features/salaries/Actions/profitActions'

const money = (value: number) => value.toFixed(2)

function job(overrides: Partial<JobProfitRow> = {}): JobProfitRow {
  return {
    id: 'job-1',
    date: '2026-12-14',
    orderNumber: 'OT-1',
    customer: 'Cliente',
    vehicle: 'Auto',
    title: 'Servicio',
    workAmount: 1200,
    laborAmount: 700,
    partsCost: 100,
    utility: 1100,
    paid: 1200,
    credit: 0,
    receivedBy: '',
    parts: [
      {
        id: 'part-1',
        name: 'Item 1',
        partNumber: null,
        quantity: 1,
        unitCost: 50,
        unitPrice: 100,
        total: 100,
        inventoryPartId: null,
        showInPdf: true,
      },
      {
        id: 'part-2',
        name: 'Item 2',
        partNumber: null,
        quantity: 1,
        unitCost: 50,
        unitPrice: 400,
        total: 400,
        inventoryPartId: null,
        showInPdf: true,
      },
    ],
    labor: [
      {
        id: 'labor-1',
        description: 'Mano de obra',
        rate: 700,
        quantity: 1,
        total: 700,
      },
    ],
    payments: [],
    ...overrides,
  }
}

const options = {
  configuredRecipients: [],
  unassignedLabel: 'SIN ASIGNAR',
  dayExpensesLabel: 'Gastos del dÃ­a',
  money,
  date: (iso: string) => iso,
  dayLabel: (iso: string) => iso,
  statusLabel: (tone: string) => tone,
}

describe('buildPlanillaModel â€” utilidad con materiales y gastos', () => {
  it('suma utilidad bruta y resta gasto de la ruta: 700 + 500 - 150 = 1050', () => {
    const model = buildPlanillaModel([job()], {
      ...options,
      expensesTotal: 150,
      expenses: [
        {
          date: '2026-12-14',
          category: 'Electricidad',
          description: '',
          amount: 150,
        },
      ],
    })

    const row = model.days[0].rows[0]
    expect(row.pu).toBe('700.00')
    expect(row.pm).toBe('500.00')
    expect(row.expenseAmount).toBe('')
    expect(row.utility).toBe('1200.00')

    expect(row.expenseItems).toBeUndefined()
    expect(row.expenses).toBe('')
    expect(row.expenses).not.toContain('Electricidad')

    const expensesRow = model.days[0].rows[1]
    expect(expensesRow.detail).toBe('Gastos del dÃ­a')
    expect(expensesRow.expenseAmount).toBe('150.00')
    expect(expensesRow.amount).toBe('1200.00')
    expect(expensesRow.utility).toBe('1050.00')
    expect(expensesRow.expenseItems?.map((item) => item.amount)).toEqual(['150.00'])
    expect(expensesRow.expenses).toContain('Electricidad')

    expect(model.totals.utility).toBe('1050.00')
    expect(model.totals.expenses).toBe('150.00')
    expect(model.totals.routeExpenses).toBe('150.00')
    expect(model.totals.pm).toBe('500.00')
    expect(model.totals.amount).toBe('1200.00')
  })

  it('muestra el costo de los items en Gastos aunque no haya gastos de la ruta', () => {
    const model = buildPlanillaModel([job()], { ...options, expenses: [] })

    const row = model.days[0].rows[0]
    expect(row.expenseAmount).toBe('')
    expect(row.utility).toBe('1200.00')
    expect(row.expenseItems).toBeUndefined()
    expect(row.expenses).toBe('')
    expect(model.totals.expenses).toBe('0.00')
    expect(model.totals.materialsCost).toBe('100.00')
    expect(model.totals.routeExpenses).toBe('0.00')
  })

  it('un gasto en otro dÃ­a resta su propio dÃ­a y la utilidad total sigue en 950', () => {
    const model = buildPlanillaModel([job({ date: '2026-12-13' })], {
      ...options,
      expenses: [
        {
          date: '2026-12-14',
          category: 'Electricidad',
          description: '',
          amount: 150,
        },
      ],
    })

    const expenseDay = model.days.find((day) => day.dateKey === '2026-12-14')
    const jobDay = model.days.find((day) => day.dateKey === '2026-12-13')
    expect(expenseDay?.rows[0].utility).toBe('-150.00')
    expect(expenseDay?.rows[0].expenseAmount).toBe('150.00')
    expect(jobDay?.rows[0].utility).toBe('1200.00')

    expect(model.totals.utility).toBe('1050.00')
    expect(model.totals.expenses).toBe('150.00')
    expect(model.totals.routeExpenses).toBe('150.00')
  })

  it('con 3 materiales: 700 + 500 (100+150+250) - 180 (50+50+80) - 150 = 870', () => {
    const model = buildPlanillaModel(
      [
        job({
          workAmount: 1200,
          partsCost: 180,
          parts: [
            {
              id: 'part-1',
              name: 'Material 1',
              partNumber: null,
              quantity: 1,
              unitCost: 50,
              unitPrice: 100,
              total: 100,
              inventoryPartId: null,
              showInPdf: true,
            },
            {
              id: 'part-2',
              name: 'Material 2',
              partNumber: null,
              quantity: 1,
              unitCost: 50,
              unitPrice: 150,
              total: 150,
              inventoryPartId: null,
              showInPdf: true,
            },
            {
              id: 'part-3',
              name: 'Material 3',
              partNumber: null,
              quantity: 1,
              unitCost: 80,
              unitPrice: 250,
              total: 250,
              inventoryPartId: null,
              showInPdf: true,
            },
          ],
        }),
      ],
      {
        ...options,
        expensesTotal: 150,
        expenses: [
          {
            date: '2026-12-14',
            category: 'Electricidad',
            description: '',
            amount: 150,
          },
        ],
      }
    )

    const row = model.days[0].rows[0]
    expect(row.pu).toBe('700.00')
    expect(row.pm).toBe('500.00')
    expect(row.expenseAmount).toBe('')
    expect(row.utility).toBe('1200.00')
    expect(row.expenseItems).toBeUndefined()
    expect(row.expenses).toBe('')
    expect(row.expenses).not.toContain('Electricidad')

    const expensesRow = model.days[0].rows[1]
    expect(expensesRow.expenseAmount).toBe('150.00')
    expect(expensesRow.amount).toBe('1200.00')
    expect(expensesRow.utility).toBe('1050.00')
    expect(expensesRow.expenses).toContain('Electricidad')

    expect(model.totals.utility).toBe('1050.00')
    expect(model.totals.expenses).toBe('150.00')
    expect(model.totals.materialsCost).toBe('180.00')
    expect(model.totals.routeExpenses).toBe('150.00')
    expect(model.totals.pm).toBe('500.00')
    expect(model.totals.amount).toBe('1200.00')
  })

  it('15 de diciembre: dos trabajos y una fila aparte con los gastos del dÃ­a', () => {
    const model = buildPlanillaModel(
      [
        job({
          id: 'job-a',
          date: '2026-12-15',
          orderNumber: 'OT-A',
          customer: 'Cliente A',
        }),
        job({
          id: 'job-b',
          date: '2026-12-15',
          orderNumber: 'OT-B',
          customer: 'Cliente B',
          workAmount: 500,
          laborAmount: 300,
          partsCost: 50,
          utility: 450,
          parts: [
            {
              id: 'part-b1',
              name: 'Material B',
              partNumber: null,
              quantity: 1,
              unitCost: 50,
              unitPrice: 200,
              total: 200,
              inventoryPartId: null,
              showInPdf: true,
            },
          ],
          labor: [
            {
              id: 'labor-b1',
              description: 'Mano de obra B',
              rate: 300,
              quantity: 1,
              total: 300,
            },
          ],
        }),
      ],
      {
        ...options,
        expensesTotal: 200,
        expenses: [
          { date: '2026-12-15', category: 'Electricidad', description: '', amount: 150 },
          { date: '2026-12-15', category: 'Comida', description: '', amount: 50 },
        ],
      }
    )

    const day = model.days.find((d) => d.dateKey === '2026-12-15')
    expect(day?.rows).toHaveLength(3)

    const [jobA, jobB, dayExpenses] = day!.rows

    expect(jobA.customer).toBe('Cliente A')
    expect(jobA.expenseAmount).toBe('')
    expect(jobA.utility).toBe('1200.00')
    expect(jobA.expenses).not.toContain('Electricidad')

    expect(jobB.customer).toBe('Cliente B')
    expect(jobB.expenseAmount).toBe('')
    expect(jobB.utility).toBe('500.00')
    expect(jobB.expenses).not.toContain('Comida')

    expect(dayExpenses.detail).toBe('Gastos del dÃ­a')
    expect(dayExpenses.expenseAmount).toBe('200.00')
    expect(dayExpenses.amount).toBe('1700.00')
    expect(dayExpenses.utility).toBe('1500.00')
    expect(dayExpenses.expenseItems?.map((item) => item.amount)).toEqual([
      '150.00',
      '50.00',
    ])
    expect(dayExpenses.expenses).toContain('Electricidad')
    expect(dayExpenses.expenses).toContain('Comida')

    expect(model.totals.utility).toBe('1500.00')
    expect(model.totals.expenses).toBe('200.00')
    expect(model.totals.materialsCost).toBe('150.00')
    expect(model.totals.routeExpenses).toBe('200.00')
    expect(model.totals.pm).toBe('700.00')
    expect(model.totals.amount).toBe('1700.00')
  })

  it('no lista en Gastos un item con costo cero', () => {
    const model = buildPlanillaModel(
      [
        job({
          parts: [
            {
              id: 'part-1',
              name: 'Item gratis',
              partNumber: null,
              quantity: 1,
              unitCost: 0,
              unitPrice: 100,
              total: 100,
              inventoryPartId: null,
              showInPdf: true,
            },
          ],
        }),
      ],
      { ...options, expenses: [] }
    )

    const row = model.days[0].rows[0]
    expect(row.expenseItems).toBeUndefined()
    expect(row.expenses).toBe('')
    expect(row.expenseAmount).toBe('')
    expect(row.utility).toBe('800.00')
  })
  it('compra de inventario: resta compra completa y material usado queda informativo', () => {
    const model = buildPlanillaModel([job()], {
      ...options,
      expenses: [],
      purchases: [
        {
          date: '2026-12-14',
          category: 'Compras de inventario',
          description: '10 tornillos',
          amount: 100,
        },
      ],
    })

    const jobRow = model.days[0].rows[0]
    expect(jobRow.utility).toBe('1200.00')
    const expensesRow = model.days[0].rows[1]
    expect(expensesRow.expenseAmount).toBe('100.00')
    expect(expensesRow.utility).toBe('1100.00')
    expect(model.totals.utility).toBe('1100.00')
    expect(model.totals.materialsCost).toBe('100.00')
    expect(model.totals.routeExpenses).toBe('0.00')
    expect(model.totals.inventoryPurchases).toBe('100.00')
    expect(model.totals.expenses).toBe('100.00')
  })
})