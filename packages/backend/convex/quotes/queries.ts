import { query } from '../_generated/server'
import { authComponent } from '../auth'
import { quotesOf } from './model'

/** Every quote, favourites first, then by priority. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    return user ? quotesOf(ctx, user._id) : []
  },
})
