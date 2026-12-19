import { v } from 'convex/values'
import { query } from '../_generated/server'
import { authComponent } from '../auth'
import { stoicOverview } from './model'

/**
 * The day's challenge, the history and the settings. The client passes its
 * own today, since a query cannot read the clock.
 */
export const overview = query({
  args: { today: v.string() },
  handler: async (ctx, { today }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    return user ? stoicOverview(ctx, user._id, today) : null
  },
})
