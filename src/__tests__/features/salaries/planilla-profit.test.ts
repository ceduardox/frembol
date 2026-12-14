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
  money,
  date: (iso: string) => iso,
  dayLabel: (iso: string) => iso,
  statusLabel: (tone: string) => tone,
}

describe('buildPlanillaModel — utilidad con materiales y gastos', () => {
  it('descuenta el costo de los items y el gasto de la ruta: 700 + 500 - 100 - 150 = 950', () => {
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
    expect(row.expenseAmount).toBe('250.00')
    expect(row.utility).toBe('950.00')

    expect(row.expenseItems?.map((item) => item.amount)).toEqual([
      '50.00',
      '50.00',
      '150.00',
    ])
    expect(row.expenses).toContain('Item 1')
    expect(row.expenses).toContain('Item 2')
    expect(row.expenses).toContain('Electricidad')

    expect(model.totals.utility).toBe('950.00')
    expect(model.totals.expenses).toBe('250.00')
    expect(model.totals.routeExpenses).toBe('150.00')
    expect(model.totals.pm).toBe('500.00')
    expect(model.totals.amount).toBe('1200.00')
  })

  it('muestra el costo de los items en Gastos aunque no haya gastos de la ruta', () => {
    const model = buildPlanillaModel([job()], { ...options, expenses: [] })

    const row = model.days[0].rows[0]
    expect(row.expenseAmount).toBe('100.00')
    expect(row.utility).toBe('1100.00')
    expect(row.expenseItems?.map((item) => item.amount)).toEqual(['50.00', '50.00'])
    expect(model.totals.expenses).toBe('100.00')
    expect(model.totals.routeExpenses).toBe('0.00')
  })

  it('un gasto en otro día resta su propio día y la utilidad total sigue en 950', () => {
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
    expect(jobDay?.rows[0].utility).toBe('1100.00')

    expect(model.totals.utility).toBe('950.00')
    expect(model.totals.expenses).toBe('250.00')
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
    expect(row.expenseAmount).toBe('330.00')
    expect(row.utility).toBe('870.00')
    expect(row.expenseItems?.map((item) => item.amount)).toEqual([
      '50.00',
      '50.00',
      '80.00',
      '150.00',
    ])
    expect(row.expenses).toContain('Material 1')
    expect(row.expenses).toContain('Material 2')
    expect(row.expenses).toContain('Material 3')
    expect(row.expenses).toContain('Electricidad')

    expect(model.totals.utility).toBe('870.00')
    expect(model.totals.expenses).toBe('330.00')
    expect(model.totals.routeExpenses).toBe('150.00')
    expect(model.totals.pm).toBe('500.00')
    expect(model.totals.amount).toBe('1200.00')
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
})
