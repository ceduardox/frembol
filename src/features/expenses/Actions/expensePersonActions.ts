'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { withAuth } from '@/lib/with-auth'

const nameSchema = z.string().trim().min(1).max(120)

export async function getExpensePeople() {
  return withAuth(
    async ({ organizationId }) => {
      return db.paymentRecipient.findMany({
        where: { organizationId, isActive: true, canSpend: true },
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      })
    },
    {
      requiredPermissions: [
        { action: PermissionAction.READ, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function addExpensePerson(input: unknown) {
  const name = nameSchema.parse(input)
  return withAuth(
    async ({ organizationId }) => {
      const existing = await db.paymentRecipient.findFirst({
        where: {
          organizationId,
          name: { equals: name, mode: 'insensitive' },
        },
        select: { id: true, name: true, isActive: true, canReceive: true },
      })
      const person = existing
        ? await db.paymentRecipient.update({
            where: { id: existing.id },
            data: {
              isActive: true,
              name: existing.name === name ? existing.name : name,
              canSpend: true,
              canReceive: existing.canReceive,
            },
            select: { id: true, name: true },
          })
        : await db.paymentRecipient.create({
            data: {
              organizationId,
              name,
              canReceive: false,
              canSpend: true,
            },
            select: { id: true, name: true },
          })
      revalidatePath('/expenses')
      revalidatePath('/settings/payment')
      return person
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}

export async function renameExpensePerson(input: unknown) {
  const parsed = z
    .object({ id: z.string().min(1), name: nameSchema })
    .parse(input)
  return withAuth(
    async ({ organizationId }) => {
      const person = await db.paymentRecipient.findFirst({
        where: { id: parsed.id, organizationId },
        select: { id: true, name: true },
      })
      if (!person) throw new Error('Persona no encontrada')
      if (person.name === parsed.name) return person

      const duplicate = await db.paymentRecipient.findFirst({
        where: {
          organizationId,
          name: { equals: parsed.name, mode: 'insensitive' },
          NOT: { id: parsed.id },
        },
        select: { id: true },
      })
      if (duplicate) throw new Error('Ya existe una persona con ese nombre')

      const updated = await db.$transaction(async (tx) => {
        const next = await tx.paymentRecipient.update({
          where: { id: person.id },
          data: { name: parsed.name },
          select: { id: true, name: true },
        })
        await tx.expense.updateMany({
          where: {
            organizationId,
            spentBy: { equals: person.name, mode: 'insensitive' },
          },
          data: { spentBy: parsed.name },
        })
        await tx.purchasePayment.updateMany({
          where: {
            organizationId,
            spentBy: { equals: person.name, mode: 'insensitive' },
          },
          data: { spentBy: parsed.name },
        })
        await tx.payment.updateMany({
          where: {
            receivedBy: { equals: person.name, mode: 'insensitive' },
          },
          data: { receivedBy: parsed.name },
        })
        return next
      })
      revalidatePath('/expenses')
      revalidatePath('/settings/payment')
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

export async function deleteExpensePerson(id: string) {
  const personId = z.string().min(1).parse(id)
  return withAuth(
    async ({ organizationId }) => {
      const person = await db.paymentRecipient.findFirst({
        where: { id: personId, organizationId },
        select: { id: true, canReceive: true },
      })
      if (!person) throw new Error('Persona no encontrada')
      if (person.canReceive) {
        await db.paymentRecipient.update({
          where: { id: person.id },
          data: { canSpend: false },
        })
      } else {
        await db.paymentRecipient.delete({ where: { id: person.id } })
      }
      revalidatePath('/expenses')
      revalidatePath('/settings/payment')
      return { id: person.id }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.MANAGE, subject: PermissionSubject.REPORTS },
      ],
    }
  )
}
