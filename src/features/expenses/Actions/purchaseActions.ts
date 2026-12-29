'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { withAuth } from '@/lib/with-auth'
import { workshopTimeZone } from '@/lib/workshop-timezone'
import { parseWorkshopDateTime, workshopDayRange } from '@/lib/workshop-datetime'
import { optionalUploadUrlSchema } from '@/lib/upload-url'
import { Prisma } from '@/generated/prisma/client'
import { onInventoryChanged } from '@/features/inventory/Lib/onInventoryChanged'
import { zonedDayKey } from '@/lib/timezone'
import { todayIso } from '@/features/salaries/Lib/salaryPeriod'
import {
  normalizeSupplierName,
  purchasePaymentState,
  roundMoney,
  toCents,
} from '../Lib/purchaseCredit'

const round = (value: number, decimals = 4) => {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function atLocalNoon(value: string, timeZone: string) {
  const date = parseWorkshopDateTime(`${value}T12:00`, timeZone)
  if (Number.isNaN(date.getTime())) throw new Error('Invalid date')
  return date
}

const purchaseItemSchema = z
  .object({
    inventoryPartId: z.string().trim().optional().nullable(),
    name: z.string().trim().max(160).optional().nullable(),
    partNumber: z.string().trim().max(120).optional().nullable(),
    category: z.string().trim().max(80).optional().nullable(),
    unit: z.string().trim().max(30).optional().nullable(),
    quantity: z.coerce.number().positive('La cantidad debe ser mayor a cero'),
    unitCost: z.coerce.number().min(0, 'El costo no puede ser negativo'),
  })
  .refine((item) => Boolean(item.inventoryPartId || item.name), {
    message: 'Cada línea necesita un repuesto o un nombre',
  })

const createPurchaseSchema = z.object({
  date: z.string().min(1),
  paymentType: z.enum(['cash', 'credit']).default('cash'),
  dueDate: z.string().trim().optional().nullable(),
  supplierId: z.string().trim().optional().nullable(),
  supplier: z.string().trim().max(160).optional(),
  documentNumber: z.string().trim().max(120).optional(),
  description: z.string().trim().max(300).optional(),
  paymentMethod: z.string().trim().max(60).optional(),
  spentBy: z.string().trim().max(120).optional(),
  receiptUrl: optionalUploadUrlSchema.optional(),
  costMode: z.enum(['last', 'average', 'keep']).default('average'),
  items: z.array(purchaseItemSchema).min(1).max(200),
})

const addPaymentSchema = z.object({
  expenseId: z.string().min(1),
  amount: z.coerce.number().positive('El monto debe ser mayor a cero'),
  date: z.string().min(1),
  paymentMethod: z.string().trim().min(1).max(60),
  spentBy: z.string().trim().max(120).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
  receiptUrl: optionalUploadUrlSchema.optional(),
  clientRequestId: z.string().trim().max(80).optional().nullable(),
})

async function resolveSupplier(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  organizationId: string,
  supplierId: string | null | undefined,
  supplierName: string | undefined
) {
  if (supplierId) {
    const supplier = await tx.supplier.findFirst({
      where: { id: supplierId, organizationId },
      select: { id: true, name: true, isActive: true },
    })
    if (!supplier) throw new Error('Proveedor no encontrado')
    if (!supplier.isActive) throw new Error('El proveedor está inactivo')
    return { id: supplier.id, name: supplier.name }
  }
  const cleanName = supplierName?.trim().replace(/\s+/g, ' ')
  if (!cleanName) return null
  const normalizedName = normalizeSupplierName(cleanName)
  const existing = await tx.supplier.findFirst({
    where: { organizationId, normalizedName },
    select: { id: true, name: true, isActive: true },
  })
  if (existing) {
    if (!existing.isActive) {
      await tx.supplier.update({ where: { id: existing.id }, data: { isActive: true } })
    }
    return { id: existing.id, name: existing.name }
  }
  try {
    const created = await tx.supplier.create({
      data: { organizationId, name: cleanName, normalizedName },
      select: { id: true, name: true },
    })
    return created
  } catch {
    const raced = await tx.supplier.findFirst({
      where: { organizationId, normalizedName },
      select: { id: true, name: true },
    })
    if (!raced) throw new Error('No se pudo guardar el proveedor')
    return raced
  }
}

type PurchaseForSerialize = {
  id: string
  kind: string
  status: string
  purchaseType: string
  date: Date
  amount: number
  supplier: string | null
  supplierId: string | null
  supplierRef: { id: string; name: string } | null
  documentNumber: string | null
  description: string | null
  paymentMethod: string | null
  spentBy: string | null
  receiptUrl: string | null
  dueDate: Date | null
  voidReason: string | null
  voidedAt: Date | null
  items: {
    id: string
    inventoryPartId: string | null
    name: string
    partNumber: string | null
    category: string | null
    unit: string | null
    quantity: number
    unitCost: number
    totalCost: number
    costMode: string | null
    unitCostBefore: number | null
    unitCostAfter: number | null
  }[]
  purchasePayments: {
    id: string
    amount: number
    date: Date
    paymentMethod: string | null
    spentBy: string | null
    receiptUrl: string | null
    note: string | null
    voidedAt: Date | null
    voidReason: string | null
    createdAt: Date
  }[]
}

function serializePurchase(purchase: PurchaseForSerialize, timeZone: string) {
  const state = purchasePaymentState({
    amount: purchase.amount,
    status: purchase.status,
    purchaseType: purchase.purchaseType,
    dueDate: purchase.dueDate,
    payments: purchase.purchasePayments.map((payment) => ({
      amount: payment.amount,
      voidedAt: payment.voidedAt,
    })),
    timeZone,
  })
  return {
    id: purchase.id,
    kind: purchase.kind,
    status: purchase.status,
    purchaseType: purchase.purchaseType,
    date: purchase.date.toISOString(),
    amount: roundMoney(purchase.amount),
    supplier: purchase.supplierRef?.name ?? purchase.supplier,
    supplierId: purchase.supplierId,
    documentNumber: purchase.documentNumber,
    description: purchase.description,
    paymentMethod: purchase.paymentMethod,
    spentBy: purchase.spentBy,
    receiptUrl: purchase.receiptUrl,
    dueDate: purchase.dueDate?.toISOString() ?? null,
    dueDateKey: state.dueDateKey,
    paidAmount: state.paid,
    balance: state.balance,
    paymentStatus: state.status,
    overdue: state.overdue,
    voidReason: purchase.voidReason,
    voidedAt: purchase.voidedAt?.toISOString() ?? null,
    items: purchase.items.map((item) => ({
      id: item.id,
      inventoryPartId: item.inventoryPartId,
      name: item.name,
      partNumber: item.partNumber,
      category: item.category,
      unit: item.unit,
      quantity: item.quantity,
      unitCost: item.unitCost,
      totalCost: item.totalCost,
      costMode: item.costMode,
      unitCostBefore: item.unitCostBefore,
      unitCostAfter: item.unitCostAfter,
    })),
    payments: purchase.purchasePayments.map((payment) => ({
      id: payment.id,
      amount: roundMoney(payment.amount),
      date: payment.date.toISOString(),
      dateKey: zonedDayKey(payment.date, timeZone),
      paymentMethod: payment.paymentMethod,
      spentBy: payment.spentBy,
      receiptUrl: payment.receiptUrl,
      note: payment.note,
      voidedAt: payment.voidedAt?.toISOString() ?? null,
      voidReason: payment.voidReason,
      createdAt: payment.createdAt.toISOString(),
    })),
  }
}

export async function createInventoryPurchase(input: unknown) {
  return withAuth(
    async ({ userId, organizationId }) => {
      const data = createPurchaseSchema.parse(input)
      const timeZone = await workshopTimeZone(organizationId)
      const purchaseDate = atLocalNoon(data.date, timeZone)
      const purchaseDateKey = zonedDayKey(purchaseDate, timeZone)
      if (purchaseDateKey > zonedDayKey(new Date(), timeZone)) {
        throw new Error('La fecha de compra no puede ser futura')
      }
      const isCredit = data.paymentType === 'credit'
      if (isCredit && !data.supplierId && !data.supplier?.trim()) {
        throw new Error('Selecciona o crea un proveedor para comprar a crédito')
      }
      let dueDate: Date | null = null
      if (isCredit && data.dueDate) {
        dueDate = atLocalNoon(data.dueDate, timeZone)
        if (zonedDayKey(dueDate, timeZone) < purchaseDateKey) {
          throw new Error('El vencimiento no puede ser anterior a la fecha de compra')
        }
      }

      const createdId = await db.$transaction(
        async (tx) => {
          const supplier = await resolveSupplier(
            tx,
            organizationId,
            data.supplierId,
            data.supplier
          )
          if (isCredit && !supplier) {
            throw new Error('Selecciona o crea un proveedor para comprar a crédito')
          }
          const lineInputs = data.items.map((item) => ({
            ...item,
            totalCost: round(item.quantity * item.unitCost),
          }))
          const createdNewParts = new Map<string, string>()
          const amount = roundMoney(
            lineInputs.reduce((sum, item) => sum + item.totalCost, 0)
          )

          if (amount <= 0) throw new Error('El total de la compra debe ser mayor a cero')

          const expense = await tx.expense.create({
            data: {
              organizationId,
              createdById: userId,
              kind: 'inventory_purchase',
              status: 'posted',
              purchaseType: data.paymentType,
              category: 'inventory',
              description: data.description || null,
              amount,
              date: purchaseDate,
              dueDate,
              paymentMethod: isCredit ? null : data.paymentMethod || null,
              spentBy: data.spentBy || null,
              receiptUrl: data.receiptUrl || null,
              supplier: supplier?.name || null,
              supplierId: supplier?.id || null,
              documentNumber: data.documentNumber || null,
            },
            select: { id: true },
          })

          for (const [lineIndex, item] of lineInputs.entries()) {
            let part: {
              id: string
              name: string
              partNumber: string | null
              category: string | null
              unit: string | null
              quantity: number
              unitCost: number
              supplier: string | null
            } | null = null

            if (!item.inventoryPartId) {
              const newKey = `${item.name!.trim().toLowerCase()}|${(item.partNumber ?? '').trim().toLowerCase()}`
              const existingId = createdNewParts.get(newKey)
              if (existingId) item.inventoryPartId = existingId
            }

            if (item.inventoryPartId) {
              const locked = await tx.$queryRaw<
                {
                  id: string
                  name: string
                  partNumber: string | null
                  category: string | null
                  unit: string | null
                  quantity: number
                  unitCost: number
                  supplier: string | null
                }[]
              >(Prisma.sql`
                SELECT id, name, "partNumber", category, unit, quantity, "unitCost", supplier
                FROM "public"."inventory_parts"
                WHERE id = ${item.inventoryPartId}
                  AND "organizationId" = ${organizationId}
                  AND "isArchived" = false
                FOR UPDATE
              `)
              part = locked[0] ?? null
              if (!part) throw new Error('Repuesto no encontrado o archivado')
            } else {
              part = await tx.inventoryPart.create({
                data: {
                  organizationId,
                  userId,
                  name: item.name!.trim(),
                  partNumber: item.partNumber?.trim() || null,
                  category: item.category?.trim() || null,
                  unit: item.unit?.trim() || null,
                  supplier: supplier?.name || data.supplier?.trim() || null,
                  quantity: 0,
                  unitCost: 0,
                  sellPrice: 0,
                },
                select: {
                  id: true,
                  name: true,
                  partNumber: true,
                  category: true,
                  unit: true,
                  quantity: true,
                  unitCost: true,
                  supplier: true,
                },
              })
              const newKey = `${item.name!.trim().toLowerCase()}|${(item.partNumber ?? '').trim().toLowerCase()}`
              createdNewParts.set(newKey, part.id)
              item.inventoryPartId = part.id
            }

            const quantityBefore = Number(part.quantity)
            const unitCostBefore = Number(part.unitCost)
            const mode = data.costMode
            let unitCostAfter = unitCostBefore
            if (mode === 'keep') {
              unitCostAfter = unitCostBefore > 0 ? unitCostBefore : item.unitCost
            } else if (mode === 'last') {
              unitCostAfter = item.unitCost
            } else if (quantityBefore > 0 && unitCostBefore > 0) {
              unitCostAfter =
                (quantityBefore * unitCostBefore + item.quantity * item.unitCost) /
                (quantityBefore + item.quantity)
            } else {
              unitCostAfter = item.unitCost
            }
            unitCostAfter = round(unitCostAfter)

            const updated = await tx.$queryRaw<
              { quantity: number; unitCost: number }[]
            >(Prisma.sql`
              UPDATE "public"."inventory_parts"
              SET quantity = quantity + ${item.quantity},
                  "unitCost" = ${unitCostAfter},
                  supplier = COALESCE(NULLIF(supplier, ''), ${supplier?.name || data.supplier?.trim() || null}::text),
                  "updatedAt" = NOW()
              WHERE id = ${part.id} AND "organizationId" = ${organizationId}
              RETURNING quantity, "unitCost"
            `)
            const quantityAfter = Number(updated[0]?.quantity ?? quantityBefore + item.quantity)

            await tx.expenseItem.create({
              data: {
                expenseId: expense.id,
                inventoryPartId: part.id,
                name: part.name,
                partNumber: part.partNumber,
                category: part.category,
                unit: part.unit,
                quantity: item.quantity,
                unitCost: item.unitCost,
                totalCost: item.totalCost,
                costMode: mode,
                quantityBefore,
                unitCostBefore,
                unitCostAfter,
                sortOrder: lineIndex,
              },
            })

            await tx.stockMovement.create({
              data: {
                organizationId,
                inventoryPartId: part.id,
                expenseId: expense.id,
                delta: item.quantity,
                quantityAfter,
                reason: 'purchase',
                unitCostBefore,
                unitCostAfter,
                note:
                  [supplier?.name || data.supplier, data.documentNumber]
                    .filter(Boolean)
                    .join(' · ') || null,
                userId,
              },
            })
          }

          if (!isCredit) {
            await tx.purchasePayment.create({
              data: {
                organizationId,
                expenseId: expense.id,
                amount,
                date: purchaseDate,
                paymentMethod: data.paymentMethod || 'cash',
                spentBy: data.spentBy || null,
                receiptUrl: data.receiptUrl || null,
                createdById: userId,
              },
            })
          }

          return expense.id
        },
        { timeout: 30000, maxWait: 10000 }
      )

      await onInventoryChanged(organizationId)
      revalidatePath('/expenses')
      revalidatePath('/inventory')
      revalidatePath('/reports')
      return { id: createdId }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

const updatePurchaseSchema = z.object({
  id: z.string().min(1),
  supplierId: z.string().trim().optional().nullable(),
  supplier: z.string().trim().max(160).optional(),
  documentNumber: z.string().trim().max(120).optional().nullable(),
  description: z.string().trim().max(300).optional().nullable(),
  dueDate: z.string().trim().optional().nullable(),
  spentBy: z.string().trim().max(120).optional().nullable(),
})

export async function updateInventoryPurchase(input: unknown) {
  const data = updatePurchaseSchema.parse(input)
  return withAuth(
    async ({ organizationId }) => {
      const timeZone = await workshopTimeZone(organizationId)
      await db.$transaction(
        async (tx) => {
          const locked = await tx.$queryRaw<
            {
              id: string
              date: Date
              purchaseType: string
              status: string
              supplierId: string | null
            }[]
          >(Prisma.sql`
            SELECT id, date, "purchaseType", status, "supplierId"
            FROM "public"."expenses"
            WHERE id = ${data.id}
              AND "organizationId" = ${organizationId}
              AND kind = 'inventory_purchase'
            FOR UPDATE
          `)
          const expense = locked[0]
          if (!expense) throw new Error('Compra no encontrada')
          if (expense.status === 'voided') throw new Error('La compra está anulada')

          let dueDate: Date | null = null
          if (data.dueDate) {
            dueDate = atLocalNoon(data.dueDate, timeZone)
            if (zonedDayKey(dueDate, timeZone) < zonedDayKey(expense.date, timeZone)) {
              throw new Error('El vencimiento no puede ser anterior a la fecha de compra')
            }
          }

          let supplier: { id: string; name: string } | null = null
          if (data.supplierId && data.supplierId === expense.supplierId) {
            const current = await tx.supplier.findFirst({
              where: { id: data.supplierId, organizationId },
              select: { id: true, name: true, isActive: true },
            })
            if (!current) throw new Error('Proveedor no encontrado')
            supplier = { id: current.id, name: current.name }
          } else {
            supplier = await resolveSupplier(
              tx,
              organizationId,
              data.supplierId,
              data.supplier
            )
          }
          if (expense.purchaseType === 'credit' && !supplier) {
            throw new Error('Selecciona o crea un proveedor para comprar a crédito')
          }

          await tx.expense.update({
            where: { id: expense.id },
            data: {
              ...(data.documentNumber !== undefined
                ? { documentNumber: data.documentNumber?.trim() || null }
                : {}),
              ...(data.description !== undefined
                ? { description: data.description?.trim() || null }
                : {}),
              ...(data.spentBy !== undefined
                ? { spentBy: data.spentBy?.trim() || null }
                : {}),
              ...(data.dueDate !== undefined ? { dueDate } : {}),
              ...(supplier
                ? { supplierId: supplier.id, supplier: supplier.name }
                : data.supplierId !== undefined || data.supplier !== undefined
                  ? { supplierId: null, supplier: null }
                  : {}),
            },
          })
        },
        { timeout: 30000, maxWait: 10000 }
      )

      revalidatePath('/expenses')
      revalidatePath('/reports')
      revalidatePath('/inventory')
      return { id: data.id }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function addPurchasePayment(input: unknown) {
  const data = addPaymentSchema.parse(input)
  return withAuth(
    async ({ userId, organizationId }) => {
      const timeZone = await workshopTimeZone(organizationId)
      const paymentDate = atLocalNoon(data.date, timeZone)
      const paymentDateKey = zonedDayKey(paymentDate, timeZone)
      const todayKey = zonedDayKey(new Date(), timeZone)
      if (paymentDateKey > todayKey) {
        throw new Error('La fecha del abono no puede ser futura')
      }
      const amount = roundMoney(data.amount)
      if (amount <= 0) throw new Error('El monto debe ser mayor a cero')

      const result = await db.$transaction(
        async (tx) => {
          const locked = await tx.$queryRaw<
            {
              id: string
              amount: number
              status: string
              kind: string
              date: Date
            }[]
          >(Prisma.sql`
            SELECT id, amount, status, kind, date
            FROM "public"."expenses"
            WHERE id = ${data.expenseId}
              AND "organizationId" = ${organizationId}
              AND kind = 'inventory_purchase'
            FOR UPDATE
          `)
          const expense = locked[0]
          if (!expense) throw new Error('Compra no encontrada')
          if (expense.status === 'voided') throw new Error('La compra está anulada')
          if (zonedDayKey(paymentDate, timeZone) < zonedDayKey(expense.date, timeZone)) {
            throw new Error('La fecha del abono no puede ser anterior a la fecha de compra')
          }
          const active = await tx.purchasePayment.findMany({
            where: { expenseId: expense.id, voidedAt: null },
            select: { amount: true },
          })
          const paid = active.reduce((sum, payment) => sum + payment.amount, 0)
          const totalCents = toCents(expense.amount)
          const paidCents = toCents(paid)
          const newCents = toCents(amount)
          if (paidCents + newCents > totalCents) {
            const balance = roundMoney(Math.max(0, expense.amount - paid))
            throw new Error(`El abono no puede superar el saldo pendiente (${balance.toFixed(2)})`)
          }
          const payment = await tx.purchasePayment.create({
            data: {
              organizationId,
              expenseId: expense.id,
              amount,
              date: paymentDate,
              paymentMethod: data.paymentMethod,
              spentBy: data.spentBy?.trim() || null,
              note: data.note?.trim() || null,
              receiptUrl: data.receiptUrl || null,
              clientRequestId: data.clientRequestId || null,
              createdById: userId,
            },
            select: { id: true },
          })
          return {
            id: payment.id,
            paid: roundMoney(paidCents / 100 + amount),
            balance: roundMoney(Math.max(0, (totalCents - paidCents - newCents) / 100)),
          }
        },
        { timeout: 30000, maxWait: 10000 }
      )

      revalidatePath('/expenses')
      revalidatePath('/reports')
      return result
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function voidPurchasePayment(input: unknown) {
  const parsed = z
    .object({ id: z.string().min(1), reason: z.string().trim().max(300).optional() })
    .parse(input)
  return withAuth(
    async ({ userId, organizationId }) => {
      await db.$transaction(
        async (tx) => {
          const lockedPayment = await tx.$queryRaw<
            { id: string; expenseId: string; voidedAt: Date | null }[]
          >(Prisma.sql`
            SELECT id, "expenseId", "voidedAt"
            FROM "public"."purchase_payments"
            WHERE id = ${parsed.id}
              AND "organizationId" = ${organizationId}
            FOR UPDATE
          `)
          const payment = lockedPayment[0]
          if (!payment) throw new Error('Abono no encontrado')
          if (payment.voidedAt) throw new Error('El abono ya está anulado')
          const locked = await tx.$queryRaw<
            { id: string; status: string; purchaseType: string }[]
          >(Prisma.sql`
            SELECT id, status, "purchaseType"
            FROM "public"."expenses"
            WHERE id = ${payment.expenseId}
              AND "organizationId" = ${organizationId}
            FOR UPDATE
          `)
          const expense = locked[0]
          if (!expense) throw new Error('Compra no encontrada')
          if (expense.status === 'voided') throw new Error('La compra está anulada')
          if (expense.purchaseType === 'cash') {
            throw new Error(
              'El pago de una compra de contado se anula anulando la compra completa.'
            )
          }
          await tx.purchasePayment.update({
            where: { id: payment.id },
            data: {
              voidedAt: new Date(),
              voidedById: userId,
              voidReason: parsed.reason?.trim() || null,
            },
          })
        },
        { timeout: 30000, maxWait: 10000 }
      )
      revalidatePath('/expenses')
      revalidatePath('/reports')
      return { voided: true }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function voidInventoryPurchase(expenseId: string, reason?: string) {
  return withAuth(
    async ({ userId, organizationId }) => {
      await db.$transaction(
        async (tx) => {
          const locked = await tx.$queryRaw<
            { id: string; status: string; purchaseType: string }[]
          >(Prisma.sql`
            SELECT id, status, "purchaseType"
            FROM "public"."expenses"
            WHERE id = ${expenseId}
              AND "organizationId" = ${organizationId}
              AND kind = 'inventory_purchase'
            FOR UPDATE
          `)
          const expense = locked[0]
          if (!expense) throw new Error('Compra no encontrada')
          if (expense.status === 'voided') throw new Error('La compra ya está anulada')

          const activePayments = await tx.purchasePayment.findMany({
            where: { expenseId, voidedAt: null },
            select: { id: true },
          })
          if (expense.purchaseType === 'credit' && activePayments.length > 0) {
            throw new Error('No se puede anular: la compra tiene abonos registrados. Anula primero los abonos.')
          }
          if (activePayments.length > 0) {
            await tx.purchasePayment.updateMany({
              where: { expenseId, voidedAt: null },
              data: {
                voidedAt: new Date(),
                voidedById: userId,
                voidReason: reason?.trim() || 'Anulación de compra',
              },
            })
          }

          await tx.expense.update({
            where: { id: expenseId },
            data: {
              status: 'voided',
              voidedAt: new Date(),
              voidedById: userId,
              voidReason: reason?.trim() || null,
            },
          })

          const items = await tx.expenseItem.findMany({
            where: { expenseId },
            orderBy: [{ sortOrder: 'desc' }, { createdAt: 'desc' }],
          })

          for (const item of items) {
            if (!item.inventoryPartId) continue
            const lockedPart = await tx.$queryRaw<
              { id: string; quantity: number; unitCost: number }[]
            >(Prisma.sql`
              SELECT id, quantity, "unitCost"
              FROM "public"."inventory_parts"
              WHERE id = ${item.inventoryPartId} AND "organizationId" = ${organizationId}
              FOR UPDATE
            `)
            const part = lockedPart[0]
            if (!part) continue

            const restoreCost =
              item.unitCostBefore != null &&
              item.unitCostAfter != null &&
              Math.abs(part.unitCost - item.unitCostAfter) < 0.0001
                ? item.unitCostBefore
                : part.unitCost

            const updated = await tx.$queryRaw<
              { quantity: number; unitCost: number }[]
            >(Prisma.sql`
              UPDATE "public"."inventory_parts"
              SET quantity = quantity - ${item.quantity},
                  "unitCost" = ${round(restoreCost)},
                  "updatedAt" = NOW()
              WHERE id = ${part.id} AND "organizationId" = ${organizationId}
              RETURNING quantity, "unitCost"
            `)
            const quantityAfter = Number(updated[0]?.quantity ?? part.quantity - item.quantity)

            await tx.stockMovement.create({
              data: {
                organizationId,
                inventoryPartId: part.id,
                expenseId,
                delta: -item.quantity,
                quantityAfter,
                reason: 'purchase_void',
                unitCostBefore: part.unitCost,
                unitCostAfter: round(restoreCost),
                note: reason?.trim() || 'Anulación de compra',
                userId,
              },
            })
          }
        },
        { timeout: 30000, maxWait: 10000 }
      )

      await onInventoryChanged(organizationId)
      revalidatePath('/expenses')
      revalidatePath('/inventory')
      revalidatePath('/reports')
      return { voided: true }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function getInventoryPurchases(input?: {
  from?: string
  to?: string
  spentBy?: string
}) {
  return withAuth(
    async ({ organizationId }) => {
      const timeZone = await workshopTimeZone(organizationId)
      const range =
        input?.from || input?.to
          ? workshopDayRange(input?.from, input?.to, timeZone, {
              start: new Date(0),
              end: new Date(),
            })
          : null
      const person = input?.spentBy?.trim()
      const where = {
        organizationId,
        kind: 'inventory_purchase',
        ...(range ? { date: { gte: range.gte, lt: range.lt } } : {}),
        ...(person
          ? { spentBy: { equals: person, mode: 'insensitive' as const } }
          : {}),
      }
      const paymentPerson = person
        ? { spentBy: { equals: person, mode: 'insensitive' as const } }
        : {}

      const [purchases, totalAgg, paidAgg, rangePayments] = await Promise.all([
        db.expense.findMany({
          where,
          orderBy: { date: 'desc' },
          take: 500,
          include: {
            supplierRef: { select: { id: true, name: true } },
            items: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
            purchasePayments: { orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] },
          },
        }),
        db.expense.aggregate({
          where: { ...where, status: 'posted' },
          _sum: { amount: true },
        }),
        range
          ? db.purchasePayment.aggregate({
              where: {
                organizationId,
                voidedAt: null,
                date: { gte: range.gte, lt: range.lt },
                ...paymentPerson,
                expense: { kind: 'inventory_purchase', status: 'posted' },
              },
              _sum: { amount: true },
            })
          : db.purchasePayment.aggregate({
              where: {
                organizationId,
                voidedAt: null,
                ...paymentPerson,
                expense: { kind: 'inventory_purchase', status: 'posted' },
              },
              _sum: { amount: true },
            }),
        range
          ? db.purchasePayment.findMany({
              where: {
                organizationId,
                voidedAt: null,
                date: { gte: range.gte, lt: range.lt },
                ...paymentPerson,
                expense: { kind: 'inventory_purchase', status: 'posted' },
              },
              orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
              select: {
                id: true,
                date: true,
                amount: true,
                paymentMethod: true,
                spentBy: true,
                note: true,
                expense: {
                  select: {
                    id: true,
                    date: true,
                    purchaseType: true,
                    supplier: true,
                    supplierRef: { select: { name: true } },
                    documentNumber: true,
                    items: { select: { name: true, quantity: true } },
                  },
                },
              },
            })
          : Promise.resolve([]),
      ])

      return {
        purchases: purchases.map((purchase) => serializePurchase(purchase, timeZone)),
        total: roundMoney(totalAgg._sum.amount ?? 0),
        paidTotal: roundMoney(paidAgg._sum.amount ?? 0),
        payments: rangePayments.map((payment) => ({
          id: payment.id,
          date: payment.date.toISOString(),
          dateKey: zonedDayKey(payment.date, timeZone),
          amount: roundMoney(payment.amount),
          paymentMethod: payment.paymentMethod,
          spentBy: payment.spentBy,
          note: payment.note,
          expenseId: payment.expense.id,
          purchaseType: payment.expense.purchaseType,
          supplier:
            payment.expense.supplierRef?.name ??
            payment.expense.supplier ??
            '-',
          documentNumber: payment.expense.documentNumber,
          products: payment.expense.items
            .map((item) => `${item.name} ×${item.quantity}`)
            .join(', '),
        })),
      }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.READ, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function getInventoryPurchaseById(id: string) {
  const expenseId = z.string().min(1).parse(id)
  return withAuth(
    async ({ organizationId }) => {
      const timeZone = await workshopTimeZone(organizationId)
      const purchase = await db.expense.findFirst({
        where: {
          id: expenseId,
          organizationId,
          kind: 'inventory_purchase',
        },
        include: {
          supplierRef: { select: { id: true, name: true } },
          items: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
          purchasePayments: { orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] },
        },
      })
      return purchase ? serializePurchase(purchase, timeZone) : null
    },
    {
      requiredPermissions: [
        { action: PermissionAction.READ, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function getPayables() {
  return withAuth(
    async ({ organizationId }) => {
      const timeZone = await workshopTimeZone(organizationId)
      const purchases = await db.expense.findMany({
        where: {
          organizationId,
          kind: 'inventory_purchase',
          status: 'posted',
          purchaseType: 'credit',
        },
        orderBy: [{ dueDate: 'asc' }, { date: 'asc' }],
        include: {
          supplierRef: { select: { id: true, name: true } },
          items: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
          purchasePayments: { orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] },
        },
      })
      const rows = purchases
        .map((purchase) => serializePurchase(purchase, timeZone))
        .filter((purchase) => purchase.balance > 0.005)
        .sort((a, b) => {
          const aKey = a.dueDateKey ?? '9999-12-31'
          const bKey = b.dueDateKey ?? '9999-12-31'
          return aKey.localeCompare(bKey) || a.date.localeCompare(b.date)
        })
      const totals = rows.reduce(
        (sum, row) => ({
          total: sum.total + row.balance,
          overdue: sum.overdue + (row.overdue ? row.balance : 0),
          count: sum.count + 1,
        }),
        { total: 0, overdue: 0, count: 0 }
      )
      return {
        rows,
        totals: {
          total: roundMoney(totals.total),
          overdue: roundMoney(totals.overdue),
          count: totals.count,
        },
        todayKey: zonedDayKey(new Date(), timeZone),
        todayIso: todayIso(),
      }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.READ, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}
