import { redirect } from 'next/navigation'

export default function LegacyDailyProfitPage() {
  redirect('/reports?tab=profit')
}
