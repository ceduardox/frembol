import { describe, expect, it } from 'vitest'
import {
  activePaymentsTotal,
  normalizeSupplierName,
  purchasePaymentState,
  roundMoney,
} from '@/features/expenses/Lib/purchaseCredit'

const timeZone = 'America/La_Paz'

describe('purchasePaymentState — compras a crédito y abonos', () => {
  it('compra a crédito sin abonos queda pendiente y no vencida', () => {
    const state = purchasePaymentState({
      amount: 1000,
      dueDate: new Date('2026-12-31T16:00:00Z'),
      payments: [],
      timeZone,
      reference: new Date('2026-12-20T16:00:00Z'),
    })
    expect(state.paid).toBe(0)
    expect(state.balance).toBe(1000)
    expect(state.status).toBe('pending')
    expect(state.overdue).toBe(false)
  })

  it('un abono parcial deja saldo y estado partial', () => {
    const state = purchasePaymentState({
      amount: 1000,
      payments: [{ amount: 400 }],
      timeZone,
      reference: new Date('2026-12-20T16:00:00Z'),
    })
    expect(state.paid).toBe(400)
    expect(state.balance).toBe(600)
    expect(state.status).toBe('partial')
  })

  it('varios abonos que completan el total dejan pagada', () => {
    const state = purchasePaymentState({
      amount: 1000,
      payments: [{ amount: 400 }, { amount: 600 }],
      timeZone,
    })
    expect(state.paid).toBe(1000)
    expect(state.balance).toBe(0)
    expect(state.status).toBe('paid')
  })

  it('ignora abonos anulados y vuelve al saldo anterior', () => {
    const state = purchasePaymentState({
      amount: 1000,
      payments: [{ amount: 400 }, { amount: 600, voidedAt: new Date() }],
      timeZone,
    })
    expect(state.paid).toBe(400)
    expect(state.balance).toBe(600)
    expect(state.status).toBe('partial')
  })

  it('marca vencida si el vencimiento es anterior al día de referencia del taller', () => {
    const state = purchasePaymentState({
      amount: 1000,
      dueDate: new Date('2026-12-19T16:00:00Z'),
      payments: [{ amount: 100 }],
      timeZone,
      reference: new Date('2026-12-20T16:00:00Z'),
    })
    expect(state.dueDateKey).toBe('2026-12-19')
    expect(state.overdue).toBe(true)
  })

  it('una compra anulada queda voided con saldo cero', () => {
    const state = purchasePaymentState({
      amount: 1000,
      status: 'voided',
      payments: [],
      timeZone,
    })
    expect(state.status).toBe('voided')
    expect(state.balance).toBe(0)
  })
})

describe('helpers de dinero y proveedores', () => {
  it('redondea a centavos y suma solo pagos activos', () => {
    expect(roundMoney(10.005)).toBe(10.01)
    expect(
      activePaymentsTotal([
        { amount: 100.1 },
        { amount: 200.2, voidedAt: new Date() },
        { amount: 50.15 },
      ])
    ).toBe(150.25)
  })

  it('normaliza espacios y mayúsculas del proveedor', () => {
    expect(normalizeSupplierName('  Repuestos   del Norte ')).toBe('repuestos del norte')
  })
})
