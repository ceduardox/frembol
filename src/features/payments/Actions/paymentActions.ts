'use server'

import { workshopTimeZone } from '@/lib/workshop-timezone'
import { toSafeWorkshopDate } from '@/lib/workshop-datetime'
import { db } from '@/lib/db'
import { issueInvoice } from '@/features/invoices/Lib/issueInvoice'
import { withAuth } from '@/lib/with-auth'
import { PermissionAction, PermissionSubject } from '@/lib/permissions'
import { createPaymentSchema, updatePaymentSchema } from '../Schema/paymentSchema'
import { revalidatePath } from 'next/cache'
import { getDocumentLockSettings } from '@/lib/document-lock.server'
import { DocumentLockedError, invoiceLockState } from '@/lib/document-lock'

async function resolveRecipient(organizationId: string, receivedBy?: string) {
  if (!receivedBy) return null
  const recipient = await db.paymentRecipient.findFirst({
    where: { organizationId, name: receivedBy, isActive: true },
    select: { name: true },
  })
  if (!recipient) throw new Error('That payment recipient is not enabled for this workshop.')
  return recipient.name
}
export async function createPayment(input: unknown) {
  return withAuth(
    async ({ organizationId }) => {
      const data = createPaymentSchema.parse(input)

      // Verify ownership: serviceRecord -> vehicle -> organizationId
      const serviceRecord = await db.serviceRecord.findFirst({
        where: { id: data.serviceRecordId, organizationId },
        select: { id: true, vehicleId: true, isProforma: true },
      })
      if (!serviceRecord) throw new Error('Service record not found')
      if (serviceRecord.isProforma) throw new Error('Pro forma jobs cannot take payments.')
      const receivedBy = await resolveRecipient(organizationId, data.receivedBy)

      const payment = await db.payment.create({
        data: {
          serviceRecordId: data.serviceRecordId,
          amount: data.amount,
          date: toSafeWorkshopDate(data.date, await workshopTimeZone(organizationId)) ?? new Date(),
          method: data.method,
          note: data.note || null,
          receiptUrl: data.receiptUrl || null,
          receivedBy,
        },
      })
      // Money against it makes the invoice the customer's document, even one
      // handed over on paper and never sent through the app.
      await issueInvoice(data.serviceRecordId, organizationId, 'paid')

      revalidatePath(
        serviceRecord.vehicleId
          ? `/vehicles/${serviceRecord.vehicleId}/service/${data.serviceRecordId}`
          : `/sales/${data.serviceRecordId}`
      )
      return {
        ...payment,
        serviceRecordId: data.serviceRecordId,
        amount: data.amount,
        method: data.method,
      }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.CREATE, subject: PermissionSubject.BILLING },
      ],
      audit: ({ result }) => ({
        action: 'payment.create',
        entity: 'Payment',
        entityId: result.id,
        details: {
          key: 'payment_create',
          params: { amount: result.amount, serviceRecordId: result.serviceRecordId },
        },
        metadata: {
          paymentId: result.id,
          serviceRecordId: result.serviceRecordId,
          amount: result.amount,
          method: result.method,
        },
      }),
    }
  )
}

export async function updatePayment(input: unknown) {
  return withAuth(
    async ({ organizationId }) => {
      const data = updatePaymentSchema.parse(input)

      const payment = await db.payment.findFirst({
        where: { id: data.id, serviceRecord: { organizationId } },
        include: {
          serviceRecord: {
            select: {
              vehicleId: true,
              id: true,
              isProforma: true,
              sentAt: true,
              manuallyPaid: true,
              totalAmount: true,
              cost: true,
              editUnlockedAt: true,
              payments: { select: { id: true, amount: true } },
            },
          },
        },
      })
      if (!payment) throw new Error('Payment not found')
      if (payment.serviceRecord.isProforma) {
        throw new Error('Pro forma jobs cannot take payments.')
      }

      // Lowering the payment that settled a locked invoice would release the
      // lock, which is the admin-only unlock in disguise. Editing a partial
      // payment, or raising one, stays open to everyone.
      const settings = await getDocumentLockSettings(organizationId)
      const before = invoiceLockState(payment.serviceRecord, settings)
      const after = invoiceLockState(
        {
          ...payment.serviceRecord,
          payments: payment.serviceRecord.payments.map((row) =>
            row.id === data.id ? { ...row, amount: data.amount } : row
          ),
        },
        settings
      )
      if (before.locked && !after.locked && before.reason) {
        throw new DocumentLockedError(before.reason)
      }

      const receivedBy = await resolveRecipient(organizationId, data.receivedBy)
      const updated = await db.payment.update({
        where: { id: data.id },
        data: {
          amount: data.amount,
          date: toSafeWorkshopDate(data.date, await workshopTimeZone(organizationId)) ?? new Date(),
          method: data.method,
          note: data.note || null,
          receiptUrl: data.receiptUrl || null,
          receivedBy,
        },
      })

      const { vehicleId, id: serviceId } = payment.serviceRecord
      revalidatePath(
        vehicleId ? `/vehicles/${vehicleId}/service/${serviceId}` : `/sales/${serviceId}`
      )
      return updated
    },
    {
      requiredPermissions: [
        { action: PermissionAction.UPDATE, subject: PermissionSubject.BILLING },
      ],
      audit: ({ result }) => ({
        action: 'payment.update',
        entity: 'Payment',
        entityId: result.id,
        details: { key: 'payment_update', params: { id: result.id, amount: result.amount } },
        metadata: {
          paymentId: result.id,
          serviceRecordId: result.serviceRecordId,
          amount: result.amount,
          method: result.method,
        },
      }),
    }
  )
}

export async function deletePayment(paymentId: string) {
  return withAuth(
    async ({ organizationId }) => {
      const payment = await db.payment.findFirst({
        where: { id: paymentId, serviceRecord: { organizationId } },
        include: {
          serviceRecord: {
            select: {
              vehicleId: true,
              id: true,
              isProforma: true,
              sentAt: true,
              manuallyPaid: true,
              totalAmount: true,
              cost: true,
              editUnlockedAt: true,
              payments: { select: { id: true, amount: true } },
            },
          },
        },
      })
      if (!payment) throw new Error('Payment not found')
      if (payment.serviceRecord.isProforma) {
        throw new Error('Pro forma jobs cannot take payments.')
      }

      // Recording payments is always allowed, but removing the payment that
      // settled a locked invoice would release the lock — the admin-only
      // unlock in disguise. Deleting a partial payment stays open to everyone,
      // since it never changes the lock.
      const settings = await getDocumentLockSettings(organizationId)
      const before = invoiceLockState(payment.serviceRecord, settings)
      const after = invoiceLockState(
        {
          ...payment.serviceRecord,
          payments: payment.serviceRecord.payments.filter((p) => p.id !== paymentId),
        },
        settings
      )
      if (before.locked && !after.locked && before.reason) {
        throw new DocumentLockedError(before.reason)
      }

      await db.payment.delete({ where: { id: paymentId } })

      const { vehicleId, id: serviceId } = payment.serviceRecord
      revalidatePath(
        vehicleId ? `/vehicles/${vehicleId}/service/${serviceId}` : `/sales/${serviceId}`
      )
      return { deleted: true, paymentId }
    },
    {
      requiredPermissions: [
        { action: PermissionAction.DELETE, subject: PermissionSubject.BILLING },
      ],
      audit: ({ result }) => ({
        action: 'payment.delete',
        entity: 'Payment',
        entityId: result.paymentId,
        details: { key: 'payment_delete', params: { id: result.paymentId } },
        metadata: { paymentId: result.paymentId },
      }),
    }
  )
}

/**
 * How much has been paid on one invoice, for the pay code dialog to watch
 * while a customer pays on their own phone. The payment is booked by the
 * vendor's webhook, not by this browser, so the page has to ask; asking for
 * one sum every few seconds is a great deal cheaper than re-rendering the
 * work order to find out.
 */
export async function getPaidTotal(serviceRecordId: string) {
  return withAuth(
    async ({ organizationId }) => {
      const record = await db.serviceRecord.findFirst({
        where: { id: serviceRecordId, organizationId },
        select: { manuallyPaid: true, payments: { select: { amount: true } } },
      })
      if (!record) throw new Error('Service record not found')
      return {
        paid: Math.round(record.payments.reduce((sum, p) => sum + p.amount, 0) * 100) / 100,
        payments: record.payments.length,
        manuallyPaid: record.manuallyPaid,
      }
    },
    {
      requiredPermissions: [{ action: PermissionAction.READ, subject: PermissionSubject.SERVICES }],
    }
  )
}


