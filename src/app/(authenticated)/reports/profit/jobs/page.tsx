import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/page-header'
import { getLayoutData } from '@/lib/get-layout-data'
import { getAuthContext } from '@/lib/get-auth-context'
import { resolveCurrencyCode, resolveCurrencyFormat } from '@/lib/currencies'
import { getDefaultProfitRange, getJobProfitReport } from '@/features/salaries/Actions/profitActions'
import { JobProfitClient } from '@/app/(authenticated)/salaries/profit/jobs/job-profit-client'

export default async function ReportsJobProfitPage() {
  const data = await getLayoutData()
  if (data.status === 'unauthenticated') redirect('/auth/sign-in')
  if (data.status === 'no-organization') redirect('/onboarding')

  const ctx = await getAuthContext()
  if (!ctx?.isAdmin) redirect('/')

  const range = await getDefaultProfitRange()
  const result = await getJobProfitReport(range)

  return (
    <>
      <PageHeader />
      <JobProfitClient
        initial={result.success && result.data ? result.data.rows : []}
        initialStart={range.startDate}
        initialEnd={range.endDate}
        currencyCode={resolveCurrencyCode(data.currencyCode)}
        currencyFormat={resolveCurrencyFormat(data.currencyFormat)}
      />
    </>
  )
}
