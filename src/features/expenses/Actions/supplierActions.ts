'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { withAuth } from '@/lib/with-auth'
import { workshopTimeZone } from '@/lib/workshop-timezone'
import {
  normalizeSupplierName,
  purchasePaymentState,
  roundMoney,
} from '../Lib/purchaseCredit'

const supplierFieldsSchema = z.object({
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().max(60).optional().nullable(),
  email: z.string().trim().max(160).optional().nullable(),
  taxId: z.string().trim().max(80).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
})

const addSupplierSchema = z.union([
  z
    .string()
    .trim()
    .min(1)
    .max(160)
    .transform((name) => ({
      name,
      phone: undefined as string | null | undefined,
      email: undefined as string | null | undefined,
      taxId: undefined as string | null | undefined,
      notes: undefined as string | null | undefined,
    })),
  supplierFieldsSchema,
])

export async function getSuppliers() {
  return withAuth(
    async ({ organizationId }) => {
      const [suppliers, timeZone] = await Promise.all([
        db.supplier.findMany({
          where: { organizationId },
          orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            taxId: true,
            notes: true,
            isActive: true,
            expenses: {
              where: { kind: 'inventory_purchase', status: 'posted' },
              select: {
                amount: true,
                purchaseType: true,
                dueDate: true,
                purchasePayments: {
                  where: { voidedAt: null },
                  select: { amount: true },
                },
              },
            },
          },
        }),
        workshopTimeZone(organizationId),
      ])

      return suppliers.map((supplier) => {
        let debt = 0
        let overdue = 0
        let openCount = 0
        for (const expense of supplier.expenses) {
          const state = purchasePaymentState({
            amount: expense.amount,
            purchaseType: expense.purchaseType,
            dueDate: expense.dueDate,
            payments: expense.purchasePayments,
            timeZone,
          })
          if (state.balance > 0.005) {
            debt += state.balance
            openCount += 1
            if (state.overdue) overdue += state.balance
          }
        }
        return {
          id: supplier.id,
          name: supplier.name,
          phone: supplier.phone,
          email: supplier.email,
          taxId: supplier.taxId,
          notes: supplier.notes,
          isActive: supplier.isActive,
          debt: roundMoney(debt),
          overdue: roundMoney(overdue),
          openCount,
        }
      })
    },
    {
      requiredPermissions: [
        { action: PermissionAction.READ, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function addSupplier(input: unknown) {
  const parsed = addSupplierSchema.parse(input)
  return withAuth(
    async ({ organizationId }) => {
      const normalizedName = normalizeSupplierName(parsed.name)
      const existing = await db.supplier.findFirst({
        where: { organizationId, normalizedName },
        select: { id: true, name: true, isActive: true },
      })
      if (existing) {
        const updated = await db.supplier.update({
          where: { id: existing.id },
          data: {
            isActive: true,
            ...(existing.name === parsed.name ? {} : { name: parsed.name }),
            ...(parsed.phone !== undefined ? { phone: parsed.phone || null } : {}),
            ...(parsed.email !== undefined ? { email: parsed.email || null } : {}),
            ...(parsed.taxId !== undefined ? { taxId: parsed.taxId || null } : {}),
            ...(parsed.notes !== undefined ? { notes: parsed.notes || null } : {}),
          },
          select: { id: true, name: true },
        })
        revalidatePath('/expenses')
        revalidatePath('/reports')
        return updated
      }
      try {
        const created = await db.supplier.create({
          data: {
            organizationId,
            name: parsed.name.trim().replace(/\s+/g, ' '),
            normalizedName,
            phone: parsed.phone?.trim() || null,
            email: parsed.email?.trim() || null,
            taxId: parsed.taxId?.trim() || null,
            notes: parsed.notes?.trim() || null,
          },
          select: { id: true, name: true },
        })
        revalidatePath('/expenses')
        revalidatePath('/reports')
        return created
      } catch {
        const raced = await db.supplier.findFirst({
          where: { organizationId, normalizedName },
          select: { id: true, name: true },
        })
        if (!raced) throw new Error('No se pudo guardar el proveedor')
        return raced
      }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function updateSupplier(input: unknown) {
  const parsed = z
    .object({
      id: z.string().min(1),
      ...supplierFieldsSchema.shape,
    })
    .parse(input)
  return withAuth(
    async ({ organizationId }) => {
      const existing = await db.supplier.findFirst({
        where: { id: parsed.id, organizationId },
        select: { id: true },
      })
      if (!existing) throw new Error('Proveedor no encontrado')
      const normalizedName = normalizeSupplierName(parsed.name)
      const duplicate = await db.supplier.findFirst({
        where: {
          organizationId,
          normalizedName,
          NOT: { id: parsed.id },
        },
        select: { id: true },
      })
      if (duplicate) throw new Error('Ya existe un proveedor con ese nombre')
      const updated = await db.supplier.update({
        where: { id: parsed.id },
        data: {
          name: parsed.name.trim().replace(/\s+/g, ' '),
          normalizedName,
          phone: parsed.phone?.trim() || null,
          email: parsed.email?.trim() || null,
          taxId: parsed.taxId?.trim() || null,
          notes: parsed.notes?.trim() || null,
        },
        select: { id: true, name: true },
      })
      revalidatePath('/expenses')
      revalidatePath('/reports')
      return updated
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function setSupplierActive(input: unknown) {
  const parsed = z.object({ id: z.string().min(1), isActive: z.boolean() }).parse(input)
  return withAuth(
    async ({ organizationId }) => {
      const existing = await db.supplier.findFirst({
        where: { id: parsed.id, organizationId },
        select: { id: true },
      })
      if (!existing) throw new Error('Proveedor no encontrado')
      await db.supplier.update({
        where: { id: parsed.id },
        data: { isActive: parsed.isActive },
      })
      revalidatePath('/expenses')
      revalidatePath('/reports')
      return { id: parsed.id, isActive: parsed.isActive }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}
