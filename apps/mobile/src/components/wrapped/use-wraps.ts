import { useQuery } from 'convex/react'
import { format, startOfDay } from 'date-fns'
import { useValue } from '@legendapp/state/react'
import { api } from '@todo/backend/convex/_generated/api'
import type { Period } from '@todo/backend/convex/wrapped/validators'
import { useReplica } from '@/state/provider'

/** The week or month in progress, for this device's calendar day. */
export function usePreview(period: Period | 'skip') {
  const store = useReplica()
  // Only the day matters: a clock that ticks every 30s would re-run the
  // query each tick and blank the tiles. Data changes still update them live.
  const now = startOfDay(useValue(store.clock$)).getTime()
  return useQuery(
    api.wrapped.queries.preview,
    period === 'skip' ? 'skip' : { period, today: format(now, 'yyyy-MM-dd'), now },
  )
}

/** A wrap stays news for three days after it arrives. */
export const FRESH_MS = 3 * 24 * 60 * 60_000
