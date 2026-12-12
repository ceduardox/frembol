import { z } from 'zod'

export const toggleSuperAdminSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  isSuperAdmin: z.boolean(),
})

export const deleteUserSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
})

export const userAccessRoleSchema = z.enum(['owner', 'admin', 'member'])

export const updateUserSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  name: z.string().trim().min(1, 'Name is required').max(120),
  email: z.string().trim().email('Invalid email address'),
  phone: z.union([z.literal(''), z.string().trim().max(40)]).optional(),
  password: z.union([z.literal(''), z.string().min(8).max(200)]).optional(),
  access: z
    .array(
      z.object({
        organizationId: z.string().min(1),
        role: userAccessRoleSchema,
      })
    )
    .optional(),
})

export const deleteOrganizationSchema = z.object({
  organizationId: z.string().min(1, 'Organization ID is required'),
})

export const updateOrganizationNameSchema = z.object({
  organizationId: z.string().min(1, 'Organization ID is required'),
  name: z.string().trim().min(1, 'Organization name is required').max(120),
})

export const userSortFields = ['name', 'email', 'createdAt', 'lastSeen', 'isSuperAdmin'] as const
export type UserSortField = (typeof userSortFields)[number]

export const adminSearchSchema = z.object({
  search: z.string().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
  sortBy: z.enum(userSortFields).default('lastSeen'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
})

export type ToggleSuperAdminInput = z.infer<typeof toggleSuperAdminSchema>
export type DeleteUserInput = z.infer<typeof deleteUserSchema>
export type UpdateUserInput = z.infer<typeof updateUserSchema>
export type DeleteOrganizationInput = z.infer<typeof deleteOrganizationSchema>
export type UpdateOrganizationNameInput = z.infer<typeof updateOrganizationNameSchema>
export type AdminSearchInput = z.infer<typeof adminSearchSchema>

