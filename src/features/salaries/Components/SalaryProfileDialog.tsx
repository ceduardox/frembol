'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  ArrowRight,
  CalendarDays,
  Loader2,
  Sparkles,
  Timer,
} from 'lucide-react'
import { toast } from 'sonner'
import { useDateSettings } from '@/components/date-settings-context'
import { Button } from '@/components/ui/button'
import { DateInput } from '@/components/ui/date-input'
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
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { updateSalaryProfile } from '../Actions/salaryActions'
import {
  addDaysIso,
  salaryPeriodFor,
  todayIso,
} from '../Lib/salaryPeriod'
import type { SalaryProfileView } from '../Lib/types'

export function SalaryProfileDialog({
  open,
  onOpenChange,
  profile,
  currencyCode,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profile: SalaryProfileView
  currencyCode: string
}) {
  const t = useTranslations('common.salaries')
  const router = useRouter()
  const { dateFormat } = useDateSettings()
  const [amount, setAmount] = useState('')
  const [dailyRate, setDailyRate] = useState('')
  const [startDate, setStartDate] = useState('')
  const [cycleType, setCycleType] = useState<'monthly' | 'days30'>('monthly')
  const [cycleDay, setCycleDay] = useState('1')
  const [saving, setSaving] = useState(false)

  const preview = useMemo(() => {
    const effectiveStart = startDate || todayIso()
    const reference = effectiveStart > todayIso() ? effectiveStart : todayIso()
    const previewProfile = {
      monthlyAmount: Number(amount) || 0,
      startDate: effectiveStart,
      cycleType,
      cycleDay: Number(cycleDay) || 1,
    }
    const current = salaryPeriodFor(previewProfile, reference)
    const next = salaryPeriodFor(previewProfile, addDaysIso(current.end, 1))
    return { current, next }
  }, [amount, startDate, cycleType, cycleDay])

  const formatRange = (range: { start: string; end: string }) => {
    const start = formatDate(new Date(`${range.start}T12:00:00`), dateFormat)
    const end = formatDate(new Date(`${range.end}T12:00:00`), dateFormat)
    return `${start} — ${end}`
  }

  useEffect(() => {
    if (!open) return
    setAmount(String(profile.monthlyAmount || ''))
    setDailyRate(profile.dailyRate ? String(profile.dailyRate) : '')
    setStartDate(profile.startDate || '')
    setCycleType(profile.cycleType === 'days30' ? 'days30' : 'monthly')
    setCycleDay(String(profile.cycleDay || 1))
  }, [open, profile])

  const save = async () => {
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      toast.error(t('invalidAmount'))
      return
    }
    setSaving(true)
    const result = await updateSalaryProfile({
      id: profile.id,
      monthlyAmount: parsedAmount,
      dailyRate: dailyRate.trim() ? Number(dailyRate) : null,
      startDate,
      cycleType,
      cycleDay: Number(cycleDay),
    })
    setSaving(false)
    if (!result.success) {
      toast.error(result.error || t('saveFailed'))
      return
    }
    toast.success(t('saved'))
    onOpenChange(false)
    router.refresh()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('configureTitle', { name: profile.name })}</DialogTitle>
          <DialogDescription>{t('configureDescription')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="salary-amount">
                {t('monthlySalary')} ({currencyCode})
              </Label>
              <Input
                id="salary-amount"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="3500.00"
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="salary-start">{t('startDate')}</Label>
              <DateInput
                id="salary-start"
                name="salaryStartDate"
                value={startDate}
                onChange={setStartDate}
                className="h-10"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="salary-daily-rate">
              {t('dailyRate')} ({currencyCode})
            </Label>
            <Input
              id="salary-daily-rate"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={dailyRate}
              onChange={(event) => setDailyRate(event.target.value)}
              placeholder={t('dailyRatePlaceholder')}
              disabled={saving}
            />
            <p className="text-muted-foreground text-xs">{t('dailyRateHint')}</p>
          </div>

          <div className="space-y-2">
            <Label>{t('cycle')}</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCycleType('monthly')}
                disabled={saving}
                className={cn(
                  'relative rounded-xl border p-3 text-left transition-all',
                  cycleType === 'monthly'
                    ? 'border-sky-500/50 bg-sky-500/10 ring-1 ring-sky-500/20'
                    : 'hover:border-sky-500/30 hover:bg-muted/40'
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1',
                      cycleType === 'monthly'
                        ? 'bg-sky-500/15 text-sky-500 ring-sky-500/25'
                        : 'bg-muted text-muted-foreground ring-border'
                    )}
                  >
                    <CalendarDays className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold">
                    {t('cycleMonthly')}
                  </span>
                  {cycleType === 'monthly' && (
                    <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-600 dark:text-sky-300">
                      {t('cycleRecommended')}
                    </span>
                  )}
                </div>
                <p className="text-muted-foreground mt-2 text-[11px] leading-snug">
                  {t('cycleMonthlyCardDesc')}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setCycleType('days30')}
                disabled={saving}
                className={cn(
                  'relative rounded-xl border p-3 text-left transition-all',
                  cycleType === 'days30'
                    ? 'border-amber-500/50 bg-amber-500/10 ring-1 ring-amber-500/20'
                    : 'hover:border-amber-500/30 hover:bg-muted/40'
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1',
                      cycleType === 'days30'
                        ? 'bg-amber-500/15 text-amber-600 ring-amber-500/25 dark:text-amber-300'
                        : 'bg-muted text-muted-foreground ring-border'
                    )}
                  >
                    <Timer className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold">
                    {t('cycleDays30')}
                  </span>
                </div>
                <p className="text-muted-foreground mt-2 text-[11px] leading-snug">
                  {t('cycleDays30CardDesc')}
                </p>
              </button>
            </div>
          </div>

          {profile.cycleType === 'days30' && cycleType === 'days30' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11px] leading-snug text-amber-800 dark:text-amber-200">
              <span className="min-w-0 flex-1">{t('cycleDays30ProfileHint')}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 shrink-0 border-amber-500/40 bg-background/60 text-xs"
                onClick={() => setCycleType('monthly')}
                disabled={saving}
              >
                {t('useCalendarMonth')}
              </Button>
            </div>
          )}

          {cycleType === 'monthly' && (
            <div className="bg-card space-y-3 rounded-xl border p-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="salary-cycle-day">{t('cycleDay')}</Label>
                <span className="bg-sky-500/10 text-xs font-semibold text-sky-600 dark:text-sky-300 rounded-full px-2.5 py-0.5">
                  {t('cycleDayValue', { day: Number(cycleDay) || 1 })}
                </span>
              </div>
              <div
                id="salary-cycle-day"
                className="grid grid-cols-7 gap-1.5"
                role="radiogroup"
                aria-label={t('cycleDay')}
              >
                {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => {
                  const selected = Number(cycleDay) === day
                  return (
                    <button
                      key={day}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={saving}
                      onClick={() => setCycleDay(String(day))}
                      className={cn(
                        'h-8 rounded-lg border text-xs font-semibold tabular-nums transition-all',
                        selected
                          ? 'border-sky-500 bg-sky-500 text-white shadow-sm'
                          : 'bg-background hover:border-sky-500/40 hover:bg-sky-500/5'
                      )}
                    >
                      {day}
                    </button>
                  )
                })}
              </div>
              <p className="text-muted-foreground text-[11px] leading-snug">
                {t('cycleMonthEndHint')}
              </p>
            </div>
          )}

          <div className="from-sky-500/[0.08] to-card rounded-xl border border-sky-500/20 bg-gradient-to-br p-3 shadow-sm ring-1 ring-sky-500/10">
            <p className="flex items-center gap-1.5 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-sky-500" />
              {t('cyclePreviewTitle')}
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div className="bg-card/80 rounded-lg border border-sky-500/15 p-2.5">
                <p className="text-muted-foreground text-[10px] font-medium uppercase tracking-wide">
                  {t('cyclePreviewCurrent')}
                </p>
                <p className="mt-0.5 text-xs font-semibold sm:text-sm">
                  {formatRange(preview.current)}
                </p>
              </div>
              <div className="bg-card/80 relative rounded-lg border border-sky-500/15 p-2.5">
                <ArrowRight className="text-muted-foreground/50 absolute -left-3 top-1/2 hidden h-3.5 w-3.5 -translate-y-1/2 sm:block" />
                <p className="text-muted-foreground text-[10px] font-medium uppercase tracking-wide">
                  {t('cyclePreviewNext')}
                </p>
                <p className="mt-0.5 text-xs font-semibold sm:text-sm">
                  {formatRange(preview.next)}
                </p>
              </div>
            </div>
            {cycleType === 'days30' && (
              <p className="mt-2 rounded-md bg-amber-500/10 px-2.5 py-1.5 text-[11px] leading-snug text-amber-700 dark:text-amber-300">
                {t('cycleDays30Warning')}
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            {t('cancel')}
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

