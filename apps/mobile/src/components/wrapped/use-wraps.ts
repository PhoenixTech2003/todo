import { useQuery } from 'convex/react'
import { format } from 'date-fns'
import { useValue } from '@legendapp/state/react'
import { api } from '@todo/backend/convex/_generated/api'
import type { Period } from '@todo/backend/convex/wrapped/validators'
import { useReplica } from '@/state/provider'

/** The week or month in progress, for this device's calendar day. */
export function usePreview(period: Period | 'skip') {
  const store = useReplica()
  // The replica's clock ticks every 30s, which keeps the numbers current.
  const now = useValue(store.clock$)
  return useQuery(
    api.wrapped.queries.preview,
    period === 'skip' ? 'skip' : { period, today: format(now, 'yyyy-MM-dd'), now },
  )
}

/** A wrap stays news for three days after it arrives. */
export const FRESH_MS = 3 * 24 * 60 * 60_000
