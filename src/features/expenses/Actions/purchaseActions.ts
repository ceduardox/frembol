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
  supplier: z.string().trim().max(160).optional(),
  documentNumber: z.string().trim().max(120).optional(),
  description: z.string().trim().max(300).optional(),
  paymentMethod: z.string().trim().max(60).optional(),
  spentBy: z.string().trim().max(120).optional(),
  receiptUrl: optionalUploadUrlSchema.optional(),
  costMode: z.enum(['last', 'average', 'keep']).default('average'),
  items: z.array(purchaseItemSchema).min(1).max(200),
})

export async function createInventoryPurchase(input: unknown) {
  return withAuth(
    async ({ userId, organizationId }) => {
      const data = createPurchaseSchema.parse(input)
      const timeZone = await workshopTimeZone(organizationId)
      const purchaseDate = atLocalNoon(data.date, timeZone)

      const createdId = await db.$transaction(async (tx) => {
        const lineInputs = data.items.map((item) => ({
          ...item,
          totalCost: round(item.quantity * item.unitCost),
        }))
        const createdNewParts = new Map<string, string>()
        const amount = round(lineInputs.reduce((sum, item) => sum + item.totalCost, 0))

        if (amount <= 0) throw new Error('El total de la compra debe ser mayor a cero')

        const expense = await tx.expense.create({
          data: {
            organizationId,
            createdById: userId,
            kind: 'inventory_purchase',
            status: 'posted',
            category: 'inventory',
            description: data.description || null,
            amount,
            date: purchaseDate,
            paymentMethod: data.paymentMethod || null,
            spentBy: data.spentBy || null,
            receiptUrl: data.receiptUrl || null,
            supplier: data.supplier || null,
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
                supplier: data.supplier?.trim() || null,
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
                supplier = COALESCE(NULLIF(supplier, ''), ${data.supplier?.trim() || null}::text),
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
              note: [data.supplier, data.documentNumber].filter(Boolean).join(' · ') || null,
              userId,
            },
          })
        }

        return expense.id
      }, { timeout: 30000, maxWait: 10000 })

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

export async function voidInventoryPurchase(expenseId: string, reason?: string) {
  return withAuth(
    async ({ userId, organizationId }) => {
      const expense = await db.expense.findFirst({
        where: { id: expenseId, organizationId, kind: 'inventory_purchase' },
        select: { id: true, status: true },
      })
      if (!expense) throw new Error('Compra no encontrada')
      if (expense.status === 'voided') throw new Error('La compra ya está anulada')

      await db.$transaction(async (tx) => {
        const claimed = await tx.expense.updateMany({
          where: { id: expenseId, organizationId, status: 'posted' },
          data: {
            status: 'voided',
            voidedAt: new Date(),
            voidedById: userId,
            voidReason: reason?.trim() || null,
          },
        })
        if (claimed.count === 0) throw new Error('La compra ya está anulada')

        const items = await tx.expenseItem.findMany({
          where: { expenseId },
          orderBy: [{ sortOrder: 'desc' }, { createdAt: 'desc' }],
        })

        for (const item of items) {
          if (!item.inventoryPartId) continue
          const locked = await tx.$queryRaw<
            { id: string; quantity: number; unitCost: number }[]
          >(Prisma.sql`
            SELECT id, quantity, "unitCost"
            FROM "public"."inventory_parts"
            WHERE id = ${item.inventoryPartId} AND "organizationId" = ${organizationId}
            FOR UPDATE
          `)
          const part = locked[0]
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
      })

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
      const where = {
        organizationId,
        kind: 'inventory_purchase',
        ...(range ? { date: { gte: range.gte, lt: range.lt } } : {}),
        ...(input?.spentBy?.trim()
          ? { spentBy: { equals: input.spentBy.trim(), mode: 'insensitive' as const } }
          : {}),
      }

      const [purchases, totalAgg] = await Promise.all([
        db.expense.findMany({
          where,
          orderBy: { date: 'desc' },
          take: 300,
          include: {
            items: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
          },
        }),
        db.expense.aggregate({
          where: { ...where, status: 'posted' },
          _sum: { amount: true },
        }),
      ])

      return {
        purchases: purchases.map((purchase) => ({
          id: purchase.id,
          kind: purchase.kind,
          status: purchase.status,
          date: purchase.date.toISOString(),
          amount: purchase.amount,
          supplier: purchase.supplier,
          documentNumber: purchase.documentNumber,
          description: purchase.description,
          paymentMethod: purchase.paymentMethod,
          spentBy: purchase.spentBy,
          receiptUrl: purchase.receiptUrl,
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
        })),
        total: totalAgg._sum.amount ?? 0,
      }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.READ, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}
