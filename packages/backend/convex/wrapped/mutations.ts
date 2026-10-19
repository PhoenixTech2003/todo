import { v } from 'convex/values'
import { internalMutation } from '../_generated/server'
import { internal } from '../_generated/api'
import { localDay } from '../planner/model'
import { statsFor } from './model'
import { lastClosed, nextWrapAt } from './period'
import { hasActivity } from './stats'
import { teaser } from './cards'
import type { Id } from '../_generated/dataModel'
import type { Period } from './validators'

const BATCH = 50

/** Every 15 minutes: wrap up the weeks, months and years that ended for whoever is due. */
export const runDue = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now()
    // Settings saved before wraps existed have no time yet, so are due now.
    const due = await ctx.db
      .query('planSettings')
      .withIndex('by_wrapAt', (q) => q.lte('wrapAt', now))
      .take(BATCH)
    for (const settings of due) {
      await ctx.scheduler.runAfter(0, internal.wrapped.mutations.generate, {
        owner: settings.createdBy,
        timeZone: settings.timeZone,
      })
      await ctx.db.patch(settings._id, {
        wrapAt: nextWrapAt(settings.timeZone, localDay(settings.timeZone, now), now),
      })
    }
    if (due.length === BATCH)
      await ctx.scheduler.runAfter(0, internal.wrapped.mutations.runDue, {})
    return null
  },
})

/**
 * Saves the last finished week, month and year that have no wrap yet, and tells
 * the phone. A period with nothing in it is skipped.
 */
export const generate = internalMutation({
  args: { owner: v.string(), timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, { owner, timeZone }) => {
    const now = Date.now()
    const today = localDay(timeZone, now)
    const fresh: Array<{ id: Id<'wraps'>; period: Period; text: string }> = []
    // Biggest first, so on 1 January the year leads the notification.
    for (const period of ['year', 'month', 'week'] as const) {
      const range = lastClosed(period, today)
      const existing = await ctx.db
        .query('wraps')
        .withIndex('by_createdBy_and_period_and_start', (q) =>
          q.eq('createdBy', owner).eq('period', period).eq('start', range.start),
        )
        .unique()
      if (existing) continue
      const stats = await statsFor(ctx, owner, period, range, timeZone, now)
      if (!hasActivity(stats)) continue
      const wrap = { createdBy: owner, period, ...range, generatedAt: now, stats }
      fresh.push({
        id: await ctx.db.insert('wraps', wrap),
        period,
        text: teaser(stats),
      })
    }
    if (!fresh.length) return null
    const lead = fresh[0]
    const names = fresh.map((f) => f.period).reverse()
    await ctx.scheduler.runAfter(0, internal.notifications.push.send, {
      owner,
      title:
        fresh.length > 1
          ? `Your ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are wrapped`
          : `Your ${lead.period} is wrapped`,
      body: lead.text,
      categoryId: 'wrap',
      data: { wrapId: lead.id },
    })
    return null
  },
})
