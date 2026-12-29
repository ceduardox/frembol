'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { AppCard } from '@/components/app-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  addPaymentRecipient,
  deletePaymentRecipient,
  getWorkshopPeople,
  renamePaymentRecipient,
  updateWorkshopPersonRoles,
} from '../Actions/paymentRecipientActions'

type Person = { id: string; name: string; canReceive: boolean; canSpend: boolean }

export function PaymentRecipientsCard() {
  const t = useTranslations('settings.payment')
  const tCommon = useTranslations('common')
  const [people, setPeople] = useState<Person[]>([])
  const [name, setName] = useState('')
  const [canReceive, setCanReceive] = useState(true)
  const [canSpend, setCanSpend] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)

  const load = async () => {
    const result = await getWorkshopPeople()
    setPeople(result.success && result.data ? result.data : [])
    setLoading(false)
  }

  useEffect(() => {
    void load()
  }, [])

  const add = async () => {
    if (!name.trim()) return
    if (!canReceive && !canSpend) {
      toast.error(t('roleRequired'))
      return
    }
    setSaving(true)
    const result = await addPaymentRecipient({ name, canReceive, canSpend })
    setSaving(false)
    if (!result.success) {
      toast.error(result.error || t('recipientsSaveFailed'))
      return
    }
    setName('')
    setCanReceive(true)
    setCanSpend(false)
    await load()
    toast.success(t('recipientAdded'))
  }

  const [editingPerson, setEditingPerson] = useState<Person | null>(null)
  const [editName, setEditName] = useState('')
  const [renaming, setRenaming] = useState(false)

  const openRename = (person: Person) => {
    setEditingPerson(person)
    setEditName(person.name)
  }

  const rename = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingPerson || !editName.trim() || renaming) return
    setRenaming(true)
    const result = await renamePaymentRecipient({
      id: editingPerson.id,
      name: editName.trim(),
    })
    setRenaming(false)
    if (!result.success) {
      toast.error(result.error || t('recipientsSaveFailed'))
      return
    }
    setEditingPerson(null)
    await load()
    toast.success(t('recipientUpdated'))
  }

  const remove = async (person: Person) => {
    setDeleting(person.id)
    const result = await deletePaymentRecipient(person.id)
    setDeleting(null)
    if (!result.success) {
      toast.error(result.error || t('recipientsSaveFailed'))
      return
    }
    await load()
    toast.success(t('recipientDeleted'))
  }

  const toggleRole = async (person: Person, field: 'canReceive' | 'canSpend') => {
    const next = {
      id: person.id,
      canReceive: field === 'canReceive' ? !person.canReceive : person.canReceive,
      canSpend: field === 'canSpend' ? !person.canSpend : person.canSpend,
    }
    if (!next.canReceive && !next.canSpend) {
      toast.error(t('roleRequired'))
      return
    }
    const result = await updateWorkshopPersonRoles(next)
    if (!result.success) {
      toast.error(result.error || t('recipientsSaveFailed'))
      return
    }
    await load()
  }

  return (
    <AppCard
      icon={UserRound}
      title={t('peopleTitle')}
      contentClassName="space-y-4"
    >
      <p className="text-muted-foreground text-sm">{t('peopleDescription')}</p>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-2">
          <Label htmlFor="recipient-name">{t('recipientName')}</Label>
          <Input
            id="recipient-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('recipientPlaceholder')}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void add()
              }
            }}
            disabled={saving}
          />
        </div>
        <div className="flex items-center gap-4 pb-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-sm">
            <Checkbox
              checked={canReceive}
              onCheckedChange={(value) => setCanReceive(value === true)}
            />
            {t('roleReceives')}
          </label>
          <label className="flex cursor-pointer items-center gap-1.5 text-sm">
            <Checkbox
              checked={canSpend}
              onCheckedChange={(value) => setCanSpend(value === true)}
            />
            {t('roleSpends')}
          </label>
        </div>
        <Button onClick={() => void add()} disabled={saving || !name.trim()}>
          {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
          {t('addRecipient')}
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" />
        </div>
      ) : people.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t('recipientsEmpty')}</p>
      ) : (
        <div className="space-y-1.5">
          {people.map((person) => (
            <div
              key={person.id}
              className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-2"
            >
              <UserRound className="text-muted-foreground h-4 w-4" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {person.name}
              </span>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                <Checkbox
                  checked={person.canReceive}
                  onCheckedChange={() => void toggleRole(person, 'canReceive')}
                />
                {t('roleReceives')}
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                <Checkbox
                  checked={person.canSpend}
                  onCheckedChange={() => void toggleRole(person, 'canSpend')}
                />
                {t('roleSpends')}
              </label>
              {person.canReceive && person.canSpend && (
                <Badge variant="outline" className="text-[10px]">
                  {t('roleReceives')} + {t('roleSpends')}
                </Badge>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-foreground h-8 w-8"
                onClick={() => openRename(person)}
                aria-label={t('editRecipient')}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive h-8 w-8"
                disabled={deleting === person.id}
                onClick={() => void remove(person)}
                aria-label={t('deleteRecipient')}
              >
                {deleting === person.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(editingPerson)}
        onOpenChange={(open) => {
          if (!open && !renaming) setEditingPerson(null)
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <form onSubmit={rename} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('renameRecipientTitle')}</DialogTitle>
              <DialogDescription>{t('renameRecipientDescription')}</DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="recipient-edit-name">{t('recipientName')}</Label>
              <Input
                id="recipient-edit-name"
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
                maxLength={120}
                autoFocus
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingPerson(null)}
                disabled={renaming}
              >
                {tCommon('buttons.cancel')}
              </Button>
              <Button type="submit" disabled={renaming || !editName.trim()}>
                {renaming && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                {tCommon('buttons.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppCard>
  )
}
