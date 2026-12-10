'use client'

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, Plus, Trash2, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { AppCard } from '@/components/app-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  addPaymentRecipient,
  deletePaymentRecipient,
  getPaymentRecipients,
} from '../Actions/paymentRecipientActions'

type Recipient = { id: string; name: string }

export function PaymentRecipientsCard() {
  const t = useTranslations('settings.payment')
  const [recipients, setRecipients] = useState<Recipient[]>([])
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)

  useEffect(() => {
    getPaymentRecipients().then((result) => {
      setRecipients(result.success && result.data ? result.data : [])
      setLoading(false)
    })
  }, [])

  const add = async () => {
    if (!name.trim()) return
    setSaving(true)
    const result = await addPaymentRecipient(name)
    setSaving(false)
    if (!result.success) {
      toast.error(result.error || t('recipientsSaveFailed'))
      return
    }
    setName('')
    const next = await getPaymentRecipients()
    setRecipients(next.success && next.data ? next.data : [])
    toast.success(t('recipientAdded'))
  }

  const remove = async (recipient: Recipient) => {
    setDeleting(recipient.id)
    const result = await deletePaymentRecipient(recipient.id)
    setDeleting(null)
    if (!result.success) {
      toast.error(result.error || t('recipientsSaveFailed'))
      return
    }
    setRecipients((current) => current.filter((row) => row.id !== recipient.id))
    toast.success(t('recipientDeleted'))
  }

  return (
    <AppCard
      icon={UserRound}
      title={t('recipientsTitle')}
      contentClassName="space-y-4"
    >
      <p className="text-muted-foreground text-sm">{t('recipientsDescription')}</p>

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
        <Button onClick={() => void add()} disabled={saving || !name.trim()}>
          {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Plus className="mr-1 h-4 w-4" />}
          {t('addRecipient')}
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="text-muted-foreground h-4 w-4 animate-spin" />
        </div>
      ) : recipients.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t('recipientsEmpty')}</p>
      ) : (
        <div className="space-y-1.5">
          {recipients.map((recipient) => (
            <div
              key={recipient.id}
              className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2"
            >
              <UserRound className="text-muted-foreground h-4 w-4" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {recipient.name}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive h-8 w-8"
                disabled={deleting === recipient.id}
                onClick={() => void remove(recipient)}
                aria-label={t('deleteRecipient')}
              >
                {deleting === recipient.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
              </Button>
            </div>
          ))}
        </div>
      )}
    </AppCard>
  )
}
