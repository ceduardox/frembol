'use server'

import { hashPassword } from 'better-auth/crypto'
import { db } from '@/lib/db'
import { demoGuard } from '@/lib/demo'
import { withSuperAdmin } from '@/lib/with-super-admin'
import { updateUserSchema } from '../Schema/adminSchema'

export async function updateUser(input: {
  userId: string
  name: string
  email: string
  phone?: string
  password?: string
  access?: { organizationId: string; role: 'owner' | 'admin' | 'member' }[]
}) {
  return withSuperAdmin(async (ctx) => {
    demoGuard()
    const { userId, name, email, phone, password, access } = updateUserSchema.parse(input)

    const current = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    })
    if (!current) throw new Error('User not found')

    const emailTaken = await db.user.findFirst({
      where: { email, NOT: { id: userId } },
      select: { id: true },
    })
    if (emailTaken) throw new Error('Email is already in use')

    const updated = await db.user.update({
      where: { id: userId },
      data: {
        name,
        email,
        phone: phone?.trim() ? phone.trim() : null,
        ...(current.email !== email ? { emailVerified: false } : {}),
      },
      select: { id: true, name: true, email: true, phone: true },
    })

    if (password) {
      const hashed = await hashPassword(password)
      const credential = await db.account.findFirst({
        where: { userId, providerId: 'credential' },
        select: { id: true },
      })

      if (credential) {
        await db.account.update({
          where: { id: credential.id },
          data: { password: hashed },
        })
      } else {
        await db.account.create({
          data: {
            userId,
            accountId: userId,
            providerId: 'credential',
            password: hashed,
          },
        })
      }

      if (userId !== ctx.userId) {
        await db.session.deleteMany({ where: { userId } })
      }
    }

    if (access) {
      const organizationIds = [...new Set(access.map((entry) => entry.organizationId))]
      const organizations = await db.organization.findMany({
        where: { id: { in: organizationIds } },
        select: { id: true },
      })
      if (organizations.length !== organizationIds.length) {
        throw new Error('Organization not found')
      }

      const currentMemberships = await db.organizationMember.findMany({
        where: { userId },
        select: { organizationId: true, role: true },
      })
      const nextRoles = new Map(access.map((entry) => [entry.organizationId, entry.role]))

      for (const membership of currentMemberships) {
        if (membership.role !== 'owner' || nextRoles.get(membership.organizationId) === 'owner') {
          continue
        }

        const ownerCount = await db.organizationMember.count({
          where: { organizationId: membership.organizationId, role: 'owner' },
        })
        const nextOwnerCount = access.filter(
          (entry) =>
            entry.organizationId === membership.organizationId && entry.role === 'owner'
        ).length

        if (ownerCount - 1 + nextOwnerCount < 1) {
          throw new Error('Every organization needs at least one owner')
        }
      }

      await db.$transaction(async (tx) => {
        const removedOrganizationIds = currentMemberships
          .filter((membership) => !nextRoles.has(membership.organizationId))
          .map((membership) => membership.organizationId)

        if (removedOrganizationIds.length > 0) {
          await tx.organizationMember.deleteMany({
            where: { userId, organizationId: { in: removedOrganizationIds } },
          })
        }

        for (const [organizationId, role] of nextRoles) {
          const current = currentMemberships.find(
            (membership) => membership.organizationId === organizationId
          )
          if (current && current.role === role) continue

          await tx.organizationMember.upsert({
            where: { userId_organizationId: { userId, organizationId } },
            update: { role, roleId: null },
            create: { userId, organizationId, role },
          })
        }
      })
    }

    return updated
  })
}
