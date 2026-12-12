'use client'

import { ProfitPlanillaClient } from '@/features/salaries/Components/ProfitPlanillaClient'

export function ReportsProfitTab({
  currencyCode,
  currencyFormat,
}: {
  currencyCode: string
  currencyFormat: 'symbol' | 'code'
}) {
  return (
    <ProfitPlanillaClient
      embedded
      currencyCode={currencyCode}
      currencyFormat={currencyFormat}
    />
  )
}
