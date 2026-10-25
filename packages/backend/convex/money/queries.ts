import { v } from 'convex/values'
import { internalQuery, query } from '../_generated/server'
import { authComponent } from '../auth'
import { moneyAppUrl, moneyLinkFor } from './model'
import { moneyItemValidator, moneyLogValidator } from './validators'

/** Whether this account is connected to Money, for the connect and calendar pages. */
export const connection = query({
  args: {},
  returns: v.union(v.null(), v.object({ connectedAt: v.number() })),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    const link = user ? await moneyLinkFor(ctx, user._id) : null
    return link?.connectedAt ? { connectedAt: link.connectedAt } : null
  },
})

export const ownerForToken = internalQuery({
  args: { tokenHash: v.string() },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { tokenHash }) => {
    const link = await ctx.db
      .query('moneyLinks')
      .withIndex('by_tokenHash', (q) => q.eq('tokenHash', tokenHash))
      .unique()
    return link?.connectedAt ? link.createdBy : null
  },
})

export const moneyToken = internalQuery({
  args: { owner: v.string() },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { owner }) => (await moneyLinkFor(ctx, owner))?.moneyToken ?? null,
})

/** Money's bills and repayments, live; null until the first snapshot arrives. */
export const moneyCalendar = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      items: v.array(moneyItemValidator),
      log: v.union(v.null(), moneyLogValidator),
      syncedAt: v.number(),
      /** Where to open Money, for the "log your spending" nudge. */
      appUrl: v.union(v.null(), v.string()),
    }),
  ),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user || !(await moneyLinkFor(ctx, user._id))?.connectedAt) return null
    const snapshot = await ctx.db
      .query('moneyCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', user._id))
      .unique()
    return snapshot
      ? { items: snapshot.items, log: snapshot.log ?? null, syncedAt: snapshot.syncedAt, appUrl: moneyAppUrl() ?? null }
      : null
  },
})
