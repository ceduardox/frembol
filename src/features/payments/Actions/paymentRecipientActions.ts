'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/lib/db'
import { withAuth } from '@/lib/with-auth'

const nameSchema = z.string().trim().min(1).max(120)

function assertAdmin(ctx: { isAdmin: boolean }) {
  if (!ctx.isAdmin) throw new Error('Only owners and admins can manage payment recipients.')
}

export async function getPaymentRecipients() {
  return withAuth(async (ctx) => {
    const recipients = await db.paymentRecipient.findMany({
      where: { organizationId: ctx.organizationId, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    })
    return recipients
  })
}

export async function addPaymentRecipient(input: unknown) {
  const name = nameSchema.parse(input)
  return withAuth(async (ctx) => {
    assertAdmin(ctx)
    const existing = await db.paymentRecipient.findFirst({
      where: { organizationId: ctx.organizationId, name },
      select: { id: true },
    })
    const recipient = existing
      ? await db.paymentRecipient.update({
          where: { id: existing.id },
          data: { isActive: true, name },
          select: { id: true, name: true },
        })
      : await db.paymentRecipient.create({
          data: { organizationId: ctx.organizationId, name },
          select: { id: true, name: true },
        })
    revalidatePath('/settings/payment')
    return recipient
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
        name: parsed.name,
        NOT: { id: parsed.id },
      },
      select: { id: true },
    })
    if (duplicate) throw new Error('A payment recipient with that name already exists.')

    const updated = await db.paymentRecipient.update({
      where: { id: parsed.id },
      data: { name: parsed.name },
      select: { id: true, name: true },
    })
    revalidatePath('/settings/payment')
    return updated
  })
}
