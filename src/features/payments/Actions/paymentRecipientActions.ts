'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withAuth } from '@/lib/with-auth'

const nameSchema = z.string().trim().min(1).max(120)

function assertAdmin(ctx: { isAdmin: boolean }) {
  if (!ctx.isAdmin) throw new Error('Only owners and admins can manage people.')
}

const addSchema = z.union([
  nameSchema,
  z.object({
    name: nameSchema,
    canReceive: z.boolean().optional(),
    canSpend: z.boolean().optional(),
  }),
])

export async function getWorkshopPeople() {
  return withAuth(async (ctx) => {
    return db.paymentRecipient.findMany({
      where: { organizationId: ctx.organizationId, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, canReceive: true, canSpend: true },
    })
  })
}

export async function getPaymentRecipients() {
  return withAuth(async (ctx) => {
    const recipients = await db.paymentRecipient.findMany({
      where: {
        organizationId: ctx.organizationId,
        isActive: true,
        canReceive: true,
      },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    })
    return recipients
  })
}

export async function addPaymentRecipient(input: unknown) {
  const parsed = addSchema.parse(input)
  const data = typeof parsed === 'string' ? { name: parsed, canReceive: true, canSpend: false } : {
    name: parsed.name,
    canReceive: parsed.canReceive ?? true,
    canSpend: parsed.canSpend ?? false,
  }
  const name = data.name
  return withAuth(async (ctx) => {
    assertAdmin(ctx)
    const existing = await db.paymentRecipient.findFirst({
      where: {
        organizationId: ctx.organizationId,
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true, name: true, canReceive: true, canSpend: true, isActive: true },
    })
    const person = existing
      ? await db.paymentRecipient.update({
          where: { id: existing.id },
          data: {
            isActive: true,
            name: existing.name === name ? existing.name : name,
            canReceive: existing.canReceive || data.canReceive,
            canSpend: existing.canSpend || data.canSpend,
          },
          select: { id: true, name: true, canReceive: true, canSpend: true },
        })
      : await db.paymentRecipient.create({
          data: {
            organizationId: ctx.organizationId,
            name,
            canReceive: data.canReceive,
            canSpend: data.canSpend,
          },
          select: { id: true, name: true, canReceive: true, canSpend: true },
        })
    revalidatePath('/settings/payment')
    revalidatePath('/expenses')
    return person
  })
}

export async function updateWorkshopPersonRoles(input: unknown) {
  const parsed = z
    .object({
      id: z.string().min(1),
      canReceive: z.boolean(),
      canSpend: z.boolean(),
    })
    .parse(input)
  return withAuth(async (ctx) => {
    assertAdmin(ctx)
    if (!parsed.canReceive && !parsed.canSpend) {
      throw new Error('La persona debe cobrar, gastar o ambas.')
    }
    const existing = await db.paymentRecipient.findFirst({
      where: { id: parsed.id, organizationId: ctx.organizationId },
      select: { id: true },
    })
    if (!existing) throw new Error('Persona no encontrada')
    const updated = await db.paymentRecipient.update({
      where: { id: parsed.id },
      data: { canReceive: parsed.canReceive, canSpend: parsed.canSpend },
      select: { id: true, name: true, canReceive: true, canSpend: true },
    })
    revalidatePath('/settings/payment')
    revalidatePath('/expenses')
    return updated
  })
}

export async function deletePaymentRecipient(id: string) {
  const recipientId = z.string().min(1).parse(id)
  return withAuth(async (ctx) => {
    assertAdmin(ctx)
    const recipient = await db.paymentRecipient.findFirst({
      where: { id: recipientId, organizationId: ctx.organizationId },
      select: { id: true },
    })
    if (!recipient) throw new Error('Recipient not found')
    await db.paymentRecipient.delete({ where: { id: recipient.id } })
    revalidatePath('/settings/payment')
    revalidatePath('/expenses')
    return { id: recipient.id }
  })
}

export async function renamePaymentRecipient(input: unknown) {
  const parsed = z
    .object({
      id: z.string().min(1, 'Recipient ID is required'),
      name: nameSchema,
    })
    .parse(input)

  return withAuth(async (ctx) => {
    assertAdmin(ctx)
    const recipient = await db.paymentRecipient.findFirst({
      where: { id: parsed.id, organizationId: ctx.organizationId },
      select: { id: true, name: true },
    })
    if (!recipient) throw new Error('Recipient not found')
    if (recipient.name === parsed.name) return recipient

    const duplicate = await db.paymentRecipient.findFirst({
      where: {
        organizationId: ctx.organizationId,
        name: { equals: parsed.name, mode: 'insensitive' },
        NOT: { id: parsed.id },
      },
      select: { id: true },
    })
    if (duplicate) throw new Error('Ya existe una persona con ese nombre.')

    const updated = await db.$transaction(async (tx) => {
      const next = await tx.paymentRecipient.update({
        where: { id: parsed.id },
        data: { name: parsed.name },
        select: { id: true, name: true },
      })
      await tx.payment.updateMany({
        where: {
          receivedBy: { equals: recipient.name, mode: 'insensitive' },
        },
        data: { receivedBy: parsed.name },
      })
      await tx.expense.updateMany({
        where: {
          organizationId: ctx.organizationId,
          spentBy: { equals: recipient.name, mode: 'insensitive' },
        },
        data: { spentBy: parsed.name },
      })
      await tx.purchasePayment.updateMany({
        where: {
          organizationId: ctx.organizationId,
          spentBy: { equals: recipient.name, mode: 'insensitive' },
        },
        data: { spentBy: parsed.name },
      })
      return next
    })
    revalidatePath('/settings/payment')
    revalidatePath('/expenses')
    revalidatePath('/reports')
    return updated
  })
}
