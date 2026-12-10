import { z } from 'zod'

export const createPaymentSchema = z.object({
  serviceRecordId: z.string(),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0'),
  date: z.string().default(() => new Date().toISOString()),
  method: z.enum(['cash', 'card', 'transfer', 'qr', 'other']).default('other'),
  note: z.string().optional(),
  receivedBy: z.string().trim().max(120).optional(),
})

export const updatePaymentSchema = z.object({
  id: z.string(),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0'),
  date: z.string().default(() => new Date().toISOString()),
  method: z.enum(['cash', 'card', 'transfer', 'qr', 'other']).default('other'),
  note: z.string().optional(),
  receivedBy: z.string().trim().max(120).optional(),
})

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>
