import { v } from 'convex/values'
import { mutation, query } from '../_generated/server'
import { authComponent } from '../auth'

/** Called by the mobile app after the user grants notification permission. */
export const registerExpoPushToken = mutation({
  args: {
    token: v.string(),
    platform: v.union(v.literal('ios'), v.literal('android')),
  },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    // A device that changes hands keeps its token; it now belongs to whoever
    // signed in last.
    const existing = await ctx.db
      .query('expoPushTokens')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .unique()
    if (existing) {
      await ctx.db.patch(existing._id, {
        createdBy: user._id,
        platform: args.platform,
      })
      return
    }
    await ctx.db.insert('expoPushTokens', { ...args, createdBy: user._id })
  },
})

/** Called on sign-out so the device stops receiving the account's reminders. */
export const unregisterExpoPushToken = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    const existing = await ctx.db
      .query('expoPushTokens')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .unique()
    if (existing?.createdBy === user._id) await ctx.db.delete(existing._id)
  },
})

/** The newest first, for the desktop app to show as they arrive. */
export const desktopAlerts = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return []
    return ctx.db
      .query('desktopAlerts')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', user._id))
      .order('desc')
      .take(5)
  },
})
