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
}) {
  return withSuperAdmin(async (ctx) => {
    demoGuard()
    const { userId, name, email, phone, password } = updateUserSchema.parse(input)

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

    return updated
  })
}
