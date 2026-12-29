import { describe, expect, it } from 'vitest'
import {
  buildCashFlowModel,
  buildJobReferentialModel,
} from '@/features/salaries/Lib/planilla'
import type {
  JobProfitRow,
  ProfitCashFlowEvent,
} from '@/features/salaries/Actions/profitActions'

const money = (value: number) => value.toFixed(2)

const cashOptions = {
  unassignedLabel: 'SIN ASIGNAR',
  paymentLabel: 'Cobro',
  operatingLabel: 'Gastos operativos',
  inventoryLabel: 'Compras de inventario',
  money,
  date: (iso: string) => iso,
  dayLabel: (iso: string) => iso,
}

function event(overrides: Partial<ProfitCashFlowEvent>): ProfitCashFlowEvent {
  return {
    id: 'event-1',
    date: '2026-12-23',
    type: 'payment',
    orderId: null,
    orderNumber: null,
    customer: '',
    detail: '',
    category: null,
    supplier: null,
    documentNumber: null,
    paymentMethod: null,
    person: null,
    amount: 0,
    items: [],
    ...overrides,
  }
}

function job(overrides: Partial<JobProfitRow> = {}): JobProfitRow {
  return {
    id: 'job-1',
    date: '2026-12-22',
    orderNumber: 'OT-1',
    customer: 'Cliente',
    vehicle: 'Auto',
    title: 'Servicio',
    workAmount: 300,
    documentTotal: 300,
    laborAmount: 100,
    partsCost: 100,
    utility: 200,
    paid: 50,
    credit: 250,
    manuallyPaid: false,
    receivedBy: '',
    parts: [
      {
        id: 'part-1',
        name: 'Pastillas',
        partNumber: 'P-1',
        quantity: 1,
        unitCost: 100,
        unitPrice: 200,
        total: 200,
        inventoryPartId: null,
        showInPdf: false,
      },
    ],
    labor: [
      {
        id: 'labor-1',
        description: 'Mano de obra',
        rate: 100,
        quantity: 1,
        total: 100,
      },
    ],
    payments: [],
    ...overrides,
  }
}

describe('buildCashFlowModel — flujo de caja por fecha real', () => {
  it('una orden sin pagos ni gastos no aparece en caja', () => {
    const model = buildCashFlowModel([], cashOptions)
    expect(model.days).toHaveLength(0)
    expect(model.totals.raw).toEqual({
      received: 0,
      operating: 0,
      inventory: 0,
      expenses: 0,
      net: 0,
    })
  })

  it('ejemplo 22/23/25/28: compra 100, pagos 50 y 250, utilidad de caja 200', () => {
    const model = buildCashFlowModel(
      [
        event({ id: 'p1', date: '2026-12-25', type: 'payment', amount: 50 }),
        event({
          id: 'p2',
          date: '2026-12-28',
          type: 'payment',
          amount: 250,
          orderNumber: 'OT-1',
          customer: 'Cliente',
          detail: 'Servicio',
          person: 'Ana',
        }),
        event({
          id: 'c1',
          date: '2026-12-23',
          type: 'inventory',
          amount: 100,
          supplier: 'Proveedor',
          items: [{ name: 'Pastillas', quantity: 2 }],
          person: 'Luis',
        }),
      ],
      cashOptions
    )

    expect(model.days.map((day) => day.dateKey)).toEqual([
      '2026-12-23',
      '2026-12-25',
      '2026-12-28',
    ])
    expect(model.days[0].rows[0].net).toBe('-100.00')
    expect(model.days[1].rows[0].net).toBe('50.00')
    expect(model.days[2].rows[0].net).toBe('250.00')
    expect(model.totals.received).toBe('300.00')
    expect(model.totals.inventory).toBe('100.00')
    expect(model.totals.operating).toBe('0.00')
    expect(model.totals.expenses).toBe('100.00')
    expect(model.totals.net).toBe('200.00')
  })

  it('separa gastos operativos y compras de inventario sin duplicar materiales', () => {
    const model = buildCashFlowModel(
      [
        event({
          id: 'e1',
          date: '2026-12-23',
          type: 'operating',
          category: 'rent',
          detail: 'Alquiler',
          amount: 30,
          paymentMethod: 'cash',
        }),
        event({
          id: 'c1',
          date: '2026-12-23',
          type: 'inventory',
          amount: 100,
          items: [{ name: 'Aceite', quantity: 1 }],
        }),
        event({
          id: 'p1',
          date: '2026-12-25',
          type: 'payment',
          amount: 80,
          person: 'Ana',
          orderNumber: 'OT-2',
        }),
      ],
      {
        ...cashOptions,
        categoryLabel: (value) => `cat:${value}`,
        methodLabel: (value) => `method:${value}`,
      }
    )

    const day = model.days[0]
    expect(day.rows.map((row) => row.type)).toEqual(['operating', 'inventory'])
    expect(day.rows[0].detail).toBe('cat:rent · Alquiler')
    expect(day.rows[0].method).toBe('method:cash')
    expect(day.rows[0].net).toBe('-30.00')
    expect(day.rows[1].net).toBe('-100.00')
    expect(model.totals.operating).toBe('30.00')
    expect(model.totals.inventory).toBe('100.00')
    expect(model.totals.net).toBe('-50.00')
  })
})

describe('buildJobReferentialModel — utilidad referencial por trabajo', () => {
  it('usa todos los materiales y muestra cobro al corte, saldo y aviso manual', () => {
    const model = buildJobReferentialModel([job({ manuallyPaid: true })], {
      money,
      date: (iso) => iso,
      statusLabel: (tone) => tone,
      manualPaidMemo: 'Marcado pagado sin caja registrada',
    })

    const row = model.rows[0]
    expect(row.labor).toBe('100.00')
    expect(row.partsCharged).toBe('200.00')
    expect(row.materialsCost).toBe('100.00')
    expect(row.materials).toContain('Pastillas')
    expect(row.utility).toBe('200.00')
    expect(row.paid).toBe('50.00')
    expect(row.credit).toBe('250.00')
    expect(row.statusTone).toBe('partial')
    expect(row.manualPaidMemo).toBe('Marcado pagado sin caja registrada')
    expect(model.totals.credit).toBe('250.00')
  })
})
