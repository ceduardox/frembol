'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { CalendarCheck, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DateInput } from '@/components/ui/date-input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { formatCurrency } from '@/lib/format'
import { getAttendanceForDate, saveAttendance } from '../Actions/salaryActions'
import { todayIso } from '../Lib/salaryPeriod'
import type { SalaryProfileView } from '../Lib/types'

export function SalaryAttendanceDialog({
  open,
  onOpenChange,
  profiles,
  currencyCode,
  currencyFormat,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profiles: SalaryProfileView[]
  currencyCode: string
  currencyFormat: 'symbol' | 'code'
}) {
  const t = useTranslations('common.salaries')
  const router = useRouter()
  const [date, setDate] = useState(todayIso())
  const [present, setPresent] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    getAttendanceForDate(date).then((result) => {
      if (cancelled) return
      if (result.success && result.data) {
        setPresent(new Set(result.data.presentProfileIds))
      } else {
        setPresent(new Set())
      }
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [open, date])

  const dailyCost = (profile: SalaryProfileView) =>
    profile.dailyRate && profile.dailyRate > 0
      ? profile.dailyRate
      : profile.monthlyAmount / 30

  const total = profiles.reduce(
    (sum, profile) => sum + (present.has(profile.id) ? dailyCost(profile) : 0),
    0
  )

  const save = async () => {
    setSaving(true)
    const result = await saveAttendance({ date, profileIds: [...present] })
    setSaving(false)
    if (!result.success) {
      toast.error(result.error || t('saveFailed'))
      return
    }
    toast.success(t('attendanceSaved'))
    onOpenChange(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarCheck className="h-5 w-5 text-primary" />
            {t('attendance')}
          </DialogTitle>
          <DialogDescription>{t('attendanceDescription')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="attendance-date">{t('date')}</Label>
            <DateInput
              id="attendance-date"
              name="attendanceDate"
              value={date}
              onChange={setDate}
              className="h-10"
            />
          </div>

          <div className="max-h-72 space-y-1 overflow-y-auto rounded-lg border p-2">
            {loading ? (
              <div className="flex items-center justify-center p-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : profiles.length === 0 ? (
              <p className="text-muted-foreground p-4 text-center text-sm">
                {t('noProfiles')}
              </p>
            ) : (
              profiles.map((profile) => (
                <label
                  key={profile.id}
                  className="hover:bg-muted/60 flex cursor-pointer items-center gap-3 rounded-md px-2 py-2"
                >
                  <Checkbox
                    checked={present.has(profile.id)}
                    onCheckedChange={(checked) => {
                      setPresent((current) => {
                        const next = new Set(current)
                        if (checked === true) next.add(profile.id)
                        else next.delete(profile.id)
                        return next
                      })
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{profile.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {t('dailyCost')}: {formatCurrency(dailyCost(profile), currencyCode, currencyFormat)}
                    </span>
                  </span>
                </label>
              ))
            )}
          </div>

          <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
            <span className="text-sm font-medium">{t('attendanceTotal')}</span>
            <span className="font-semibold tabular-nums">
              {formatCurrency(total, currencyCode, currencyFormat)}
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t('cancel')}
          </Button>
          <Button onClick={() => void save()} disabled={saving || loading}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

