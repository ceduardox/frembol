'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { withAuth } from '@/lib/with-auth'
import { createExpenseSchema, updateExpenseSchema } from '../Schema/expenseSchema'

function atLocalNoon(value: string) {
  const date = new Date(`${value}T12:00:00`)
  if (Number.isNaN(date.getTime())) throw new Error('Invalid date')
  return date
}

export async function getExpenses(input?: { from?: string; to?: string }) {
  return withAuth(
    async ({ organizationId }) => {
      const gte = input?.from ? new Date(`${input.from}T00:00:00`) : undefined
      const lte = input?.to ? new Date(`${input.to}T23:59:59.999`) : undefined

      const expenses = await db.expense.findMany({
        where: {
          organizationId,
          ...(gte || lte
            ? {
                date: {
                  ...(gte ? { gte } : {}),
                  ...(lte ? { lte } : {}),
                },
              }
            : {}),
        },
        orderBy: { date: 'desc' },
        take: 500,
      })

      return {
        expenses: expenses.map((expense) => ({
          id: expense.id,
          category: expense.category,
          description: expense.description,
          amount: expense.amount,
          date: expense.date.toISOString(),
          paymentMethod: expense.paymentMethod,
          receiptUrl: expense.receiptUrl,
        })),
        total: expenses.reduce((sum, expense) => sum + expense.amount, 0),
      }
    },
    {
      requiredPermissions: [{ action: PermissionAction.READ, subject: PermissionSubject.REPORTS }],
    }
  )
}

export async function createExpense(input: unknown) {
  return withAuth(
    async ({ userId, organizationId }) => {
      const data = createExpenseSchema.parse(input)

      const created = await db.expense.create({
        data: {
          organizationId,
          createdById: userId,
          category: data.category,
          description: data.description || null,
          amount: data.amount,
          date: atLocalNoon(data.date),
          paymentMethod: data.paymentMethod || null,
          receiptUrl: data.receiptUrl || null,
        },
        select: { id: true },
      })

      revalidatePath('/expenses')
      revalidatePath('/reports')
      return created
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function updateExpense(input: unknown) {
  return withAuth(
    async ({ organizationId }) => {
      const data = updateExpenseSchema.parse(input)

      const existing = await db.expense.findFirst({
        where: { id: data.id, organizationId },
        select: { id: true },
      })
      if (!existing) throw new Error('Expense not found')

      await db.expense.update({
        where: { id: data.id },
        data: {
          ...(data.category !== undefined ? { category: data.category } : {}),
          ...(data.description !== undefined ? { description: data.description || null } : {}),
          ...(data.amount !== undefined ? { amount: data.amount } : {}),
          ...(data.date !== undefined ? { date: atLocalNoon(data.date) } : {}),
          ...(data.paymentMethod !== undefined
            ? { paymentMethod: data.paymentMethod || null }
            : {}),
          ...(data.receiptUrl !== undefined ? { receiptUrl: data.receiptUrl || null } : {}),
        },
      })

      revalidatePath('/expenses')
      revalidatePath('/reports')
      return { updated: true }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function deleteExpense(id: string) {
  return withAuth(
    async ({ organizationId }) => {
      const existing = await db.expense.findFirst({
        where: { id, organizationId },
        select: { id: true },
      })
      if (!existing) throw new Error('Expense not found')

      await db.expense.delete({ where: { id } })
      revalidatePath('/expenses')
      revalidatePath('/reports')
      return { deleted: true }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

