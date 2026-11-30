'use server'

import { db } from '@/lib/db'
import { withSuperAdmin } from '@/lib/with-super-admin'

export async function getUserAccess(userId: string) {
  return withSuperAdmin(async () => {
    if (!userId) throw new Error('User ID is required')

    const [organizations, memberships] = await Promise.all([
      db.organization.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      }),
      db.organizationMember.findMany({
        where: { userId },
        select: { organizationId: true, role: true },
      }),
    ])

    return { organizations, memberships }
  })
}
