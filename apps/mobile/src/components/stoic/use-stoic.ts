import { useEffect } from 'react'
import { format } from 'date-fns'
import { useMutation, useQuery } from 'convex/react'
import { useValue } from '@legendapp/state/react'
import { api } from '@todo/backend/convex/_generated/api'
import { useReplica } from '@/state/provider'
import { showToast } from '@/state/ui'

/**
 * Today's Stoic challenge, with its history and settings. The challenge is
 * chosen the first time any device asks for the day, unless the morning
 * push chose it first.
 */
export function useStoic() {
  // The replica's clock ticks every 30s, so the day rolls over at midnight.
  const today = format(new Date(useValue(useReplica().clock$)), 'yyyy-MM-dd')
  const overview = useQuery(api.stoic.queries.overview, { today })
  const start = useMutation(api.stoic.mutations.start)
  const missing = !!overview && !overview.today
  useEffect(() => {
    if (missing) void start({ date: today }).catch(() => {})
  }, [missing, start, today])
  return { today, overview }
}

export type StoicOverview = NonNullable<ReturnType<typeof useStoic>['overview']>
export type StoicDay = NonNullable<StoicOverview['today']>

export function useStoicActions(date: string) {
  const setStatus = useMutation(api.stoic.mutations.setStatus)
  const reroll = useMutation(api.stoic.mutations.reroll)
  const run = (work: Promise<unknown>, done?: string) =>
    work
      .then(() => done && showToast(done))
      .catch((error: Error) => showToast(errorText(error), 'error'))
  return {
    done: () => run(setStatus({ date, status: 'done' }), 'Test passed. Grade your day tonight.'),
    skip: () => run(setStatus({ date, status: 'skipped' })),
    reopen: () => run(setStatus({ date, status: 'pending' })),
    reroll: () => run(reroll({ date }), 'Here’s another. No more swaps today.'),
  }
}

export const errorText = (error: unknown) =>
  error instanceof Error
    ? ((error as Error & { data?: unknown }).data?.toString() ?? error.message)
    : 'Please try again.'
