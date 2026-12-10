'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { DailyProfitClient } from '@/app/(authenticated)/salaries/profit/daily-profit-client'
import {
  getDailyProfitReport,
  type DailyProfitRow,
} from '@/features/salaries/Actions/profitActions'
import { addDaysIso, todayIso } from '@/features/salaries/Lib/salaryPeriod'

type Totals = {
  revenue: number
  partsCost: number
  salaryCost: number
  utility: number
}

export function ReportsProfitTab({
  currencyCode,
  currencyFormat,
}: {
  currencyCode: string
  currencyFormat: 'symbol' | 'code'
}) {
  const end = todayIso()
  const start = addDaysIso(end, -30)
  const [data, setData] = useState<{ days: DailyProfitRow[]; totals: Totals } | null>(null)

  useEffect(() => {
    let cancelled = false
    getDailyProfitReport({ startDate: start, endDate: end }).then((result) => {
      if (cancelled) return
      setData(result.success && result.data ? result.data : { days: [], totals: {
        revenue: 0,
        partsCost: 0,
        salaryCost: 0,
        utility: 0,
      } })
    })
    return () => {
      cancelled = true
    }
  }, [start, end])

  if (!data) {
    return (
      <div className="flex items-center justify-center p-10">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <DailyProfitClient
      embedded
      initial={data.days}
      initialTotals={data.totals}
      initialStart={start}
      initialEnd={end}
      currencyCode={currencyCode}
      currencyFormat={currencyFormat}
    />
  )
}
