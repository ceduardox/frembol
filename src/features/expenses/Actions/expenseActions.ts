'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { withAuth } from '@/lib/with-auth'
import { workshopTimeZone } from '@/lib/workshop-timezone'
import { parseWorkshopDateTime, workshopDayRange } from '@/lib/workshop-datetime'
import { createExpenseSchema, updateExpenseSchema } from '../Schema/expenseSchema'

function atLocalNoon(value: string, timeZone: string) {
  const date = parseWorkshopDateTime(`${value}T12:00`, timeZone)
  if (Number.isNaN(date.getTime())) throw new Error('Invalid date')
  return date
}

export async function getExpenses(input?: { from?: string; to?: string }) {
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

      const expenses = await db.expense.findMany({
        where: {
          organizationId,
          ...(range ? { date: { gte: range.gte, lt: range.lt } } : {}),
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
          spentBy: expense.spentBy,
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
          date: atLocalNoon(data.date, await workshopTimeZone(organizationId)),
          paymentMethod: data.paymentMethod || null,
          spentBy: data.spentBy || null,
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
          ...(data.date !== undefined
            ? { date: atLocalNoon(data.date, await workshopTimeZone(organizationId)) }
            : {}),
          ...(data.paymentMethod !== undefined
            ? { paymentMethod: data.paymentMethod || null }
            : {}),
          ...(data.spentBy !== undefined ? { spentBy: data.spentBy || null } : {}),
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


