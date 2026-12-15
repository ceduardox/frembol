import { z } from 'zod'
import { optionalUploadUrlSchema } from '@/lib/upload-url'

export const expenseCategories = [
  'rent',
  'food',
  'utilities',
  'transport',
  'supplies',
  'salary',
  'other',
] as const

export type ExpenseCategory = string

export const createExpenseSchema = z.object({
  category: z.string().trim().min(1).max(80).default('other'),
  description: z.string().trim().max(300).optional(),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  date: z.string().min(1),
  paymentMethod: z.string().trim().max(60).optional(),
  spentBy: z.string().trim().max(120).optional(),
  receiptUrl: optionalUploadUrlSchema.optional(),
})

export const updateExpenseSchema = createExpenseSchema.partial().extend({
  id: z.string().min(1),
})

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>



