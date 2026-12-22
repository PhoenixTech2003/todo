import { useQuery } from 'convex/react'
import { addDays, format } from 'date-fns'
import { useValue } from '@legendapp/state/react'
import { api } from '@todo/backend/convex/_generated/api'
import { useReplica } from '@/state/provider'

function usePlanDays() {
  const store = useReplica()
  // The replica's clock ticks every 30s, so the plan rolls over at midnight.
  const now = new Date(useValue(store.clock$))
  const today = format(now, 'yyyy-MM-dd')
  const tomorrow = format(addDays(now, 1), 'yyyy-MM-dd')
  return { today, tomorrow }
}

/** Today's plan and tomorrow's draft, for this device's calendar day. */
export function usePlan() {
  const days = usePlanDays()
  const overview = useQuery(api.planner.queries.overview, days)
  return { ...days, overview }
}

/** Only how far along each plan is, which reads far less than the plans. */
export function usePlanStatuses() {
  return useQuery(api.planner.queries.statuses, usePlanDays())
}

export type Plan = NonNullable<
  NonNullable<ReturnType<typeof usePlan>['overview']>['tomorrow']
>

/** The message a server error carries, or a plain fallback. */
export const errorText = (error: unknown) =>
  ((error as { data?: unknown }).data as string | undefined) ??
  'Something went wrong. Try again.'
