import { z } from 'zod'

export const expenseCategories = [
  'rent',
  'food',
  'utilities',
  'transport',
  'supplies',
  'salary',
  'other',
] as const

export type ExpenseCategory = (typeof expenseCategories)[number]

export const createExpenseSchema = z.object({
  category: z.enum(expenseCategories).default('other'),
  description: z.string().trim().max(300).optional(),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  date: z.string().min(1),
  paymentMethod: z.string().trim().max(60).optional(),
})

export const updateExpenseSchema = createExpenseSchema.partial().extend({
  id: z.string().min(1),
})

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>
