'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { demoGuard } from '@/lib/demo'
import { withSuperAdmin } from '@/lib/with-super-admin'
import { updateOrganizationNameSchema } from '../Schema/adminSchema'

/**
 * Renames an organization without touching its slug, members, settings,
 * subscriptions or documents. The name is a label; everything else stays
 * exactly where it was.
 */
export async function updateOrganizationName(input: unknown) {
  return withSuperAdmin(async () => {
    demoGuard()
    const { organizationId, name } = updateOrganizationNameSchema.parse(input)

    const organization = await db.organization.update({
      where: { id: organizationId },
      data: { name },
      select: { id: true, name: true },
    })

    revalidatePath('/admin/organizations')
    revalidatePath(`/admin/organizations/${organizationId}`)
    revalidatePath('/', 'layout')

    return organization
  })
}
