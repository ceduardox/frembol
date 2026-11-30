'use client'

import { type FormEvent, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { toast } from 'sonner'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { updateUser } from '../Actions/updateUser'
import { getUserAccess } from '../Actions/getUserAccess'

type EditableUser = {
  id: string
  name: string
  email: string
  phone?: string | null
}

type OrgRole = 'owner' | 'admin' | 'member'

type OrganizationOption = {
  id: string
  name: string
}

export function EditUserDialog({
  user,
  open,
  onOpenChange,
}: {
  user: EditableUser | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const tAdmin = useTranslations('admin')
  const tCommon = useTranslations('common')
  const tSettings = useTranslations('settings')
  const tNav = useTranslations('navigation')
  const tWhatsapp = useTranslations('whatsapp')
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [organizations, setOrganizations] = useState<OrganizationOption[]>([])
  const [access, setAccess] = useState<Record<string, OrgRole>>({})
  const [loadingAccess, setLoadingAccess] = useState(false)
  const [accessLoaded, setAccessLoaded] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(user?.name ?? '')
    setEmail(user?.email ?? '')
    setPhone(user?.phone ?? '')
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirmPassword(false)
    setOrganizations([])
    setAccess({})
    setAccessLoaded(false)
  }, [open, user?.id, user?.name, user?.email, user?.phone])

  useEffect(() => {
    if (!open || !user) return
    let cancelled = false
    setLoadingAccess(true)

    getUserAccess(user.id)
      .then((result) => {
        if (cancelled) return
        if (result.success && result.data) {
          setOrganizations(result.data.organizations)
          const next: Record<string, OrgRole> = {}
          for (const membership of result.data.memberships) {
            next[membership.organizationId] = membership.role as OrgRole
          }
          setAccess(next)
          setAccessLoaded(true)
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingAccess(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, user?.id])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user) return

    if (password && password !== confirmPassword) {
      toast.error(tSettings('account.passwordsNoMatch'))
      return
    }

    if (password && password.length < 8) {
      toast.error(tSettings('account.passwordMinLength'))
      return
    }

    const accessEntries = accessLoaded
      ? organizations.flatMap((org) => {
          const role = access[org.id]
          return role ? [{ organizationId: org.id, role }] : []
        })
      : undefined

    startTransition(async () => {
      const result = await updateUser({
        userId: user.id,
        name,
        email,
        phone,
        password: password || undefined,
        access: accessEntries,
      })

      if (!result.success) {
        toast.error(result.error ?? tAdmin('users.failedUpdate'))
        return
      }

      if (password) toast.success(tSettings('account.passwordChanged'))
      onOpenChange(false)
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {tCommon('buttons.edit')}
              {user ? ` — ${user.name}` : ''}
            </DialogTitle>
            <DialogDescription>{user?.email}</DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Label htmlFor="edit-user-name">{tAdmin('users.name')}</Label>
            <Input
              id="edit-user-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-user-email">{tAdmin('users.email')}</Label>
            <Input
              id="edit-user-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="off"
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-user-phone">{tCommon('form.phone')}</Label>
            <Input
              id="edit-user-phone"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              autoComplete="off"
            />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium">{tSettings('account.changePasswordTitle')}</p>
            <Label htmlFor="edit-user-password">{tSettings('account.newPassword')}</Label>
            <div className="relative">
              <Input
                id="edit-user-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="text-muted-foreground hover:text-foreground absolute right-2 top-1/2 -translate-y-1/2"
                aria-label={showPassword ? tWhatsapp('settings.secret.hide') : tWhatsapp('settings.secret.show')}
                title={showPassword ? tWhatsapp('settings.secret.hide') : tWhatsapp('settings.secret.show')}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Label htmlFor="edit-user-confirm-password">
              {tSettings('account.confirmNewPassword')}
            </Label>
            <div className="relative">
              <Input
                id="edit-user-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((value) => !value)}
                className="text-muted-foreground hover:text-foreground absolute right-2 top-1/2 -translate-y-1/2"
                aria-label={showConfirmPassword ? tWhatsapp('settings.secret.hide') : tWhatsapp('settings.secret.show')}
                title={showConfirmPassword ? tWhatsapp('settings.secret.hide') : tWhatsapp('settings.secret.show')}
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <Separator />

          <div className="space-y-2">
            <p className="text-sm font-medium">{tAdmin('userDetails.organizations')}</p>
            {loadingAccess ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
            ) : organizations.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {tAdmin('userDetails.noOrganizations')}
              </p>
            ) : (
              <div className="max-h-56 space-y-2 overflow-y-auto rounded-md border p-2">
                {organizations.map((org) => {
                  const role = access[org.id]
                  return (
                    <div key={org.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="border-input accent-primary h-4 w-4 shrink-0 rounded"
                        checked={Boolean(role)}
                        onChange={(event) => {
                          setAccess((previous) => {
                            const next = { ...previous }
                            if (event.target.checked) {
                              next[org.id] = 'member'
                            } else {
                              delete next[org.id]
                            }
                            return next
                          })
                        }}
                      />
                      <span className="min-w-0 flex-1 truncate text-sm" title={org.name}>
                        {org.name}
                      </span>
                      <Select
                        value={role}
                        disabled={!role}
                        onValueChange={(value) =>
                          setAccess((previous) => ({
                            ...previous,
                            [org.id]: value as OrgRole,
                          }))
                        }
                      >
                        <SelectTrigger size="sm" className="w-[120px]">
                          <SelectValue placeholder="—" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="member">{tNav('sidebar.roles.member')}</SelectItem>
                          <SelectItem value="admin">{tNav('sidebar.roles.admin')}</SelectItem>
                          <SelectItem value="owner">{tNav('sidebar.roles.owner')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              {tCommon('buttons.cancel')}
            </Button>
            <Button type="submit" disabled={isPending || !user || loadingAccess}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {tCommon('buttons.saveChanges')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
