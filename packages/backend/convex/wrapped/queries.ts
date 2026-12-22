import { v } from 'convex/values'
import { query } from '../_generated/server'
import { authComponent } from '../auth'
import schema from '../schema'
import { statsFor, timeZoneOf } from './model'
import { periodOf } from './period'
import { periodValidator, statsValidator } from './validators'
import type { Period } from './validators'
import type { QueryCtx } from '../_generated/server'

const wrapValidator = schema.tables.wraps.validator.extend({
  _id: v.id('wraps'),
  _creationTime: v.number(),
})
const RECENT = 12

/** One owner's latest wraps of each period, newest first. */
async function latestWraps(ctx: QueryCtx, owner: string, perPeriod: number) {
  const recent = (period: Period) =>
    ctx.db
      .query('wraps')
      .withIndex('by_createdBy_and_period_and_start', (q) =>
        q.eq('createdBy', owner).eq('period', period),
      )
      .order('desc')
      .take(perPeriod)
  const wraps = [
    ...(await recent('week')),
    ...(await recent('month')),
    ...(await recent('year')),
  ]
  // On a shared last day, the longer period comes first.
  const order: Record<Period, number> = { year: 0, month: 1, week: 2 }
  return wraps.sort((a, b) => b.end.localeCompare(a.end) || order[a.period] - order[b.period])
}

/** The latest finished weeks, months and years, newest first. */
export const list = query({
  args: {},
  returns: v.array(wrapValidator),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    return user ? latestWraps(ctx, user._id, RECENT) : []
  },
})

/** The newest wrap alone, for a link to it: `list` reads every story in full. */
export const latest = query({
  args: {},
  returns: v.union(v.null(), wrapValidator),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    const wraps = await latestWraps(ctx, user._id, 1)
    return wraps.length ? wraps[0] : null
  },
})

export const get = query({
  args: { wrapId: v.string() },
  returns: v.union(v.null(), wrapValidator),
  handler: async (ctx, { wrapId }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    const id = ctx.db.normalizeId('wraps', wrapId)
    const wrap = id ? await ctx.db.get(id) : null
    return user && wrap?.createdBy === user._id ? wrap : null
  },
})

/**
 * The week or month in progress, so far. The client passes its own today
 * and clock, since a query cannot read them.
 */
export const preview = query({
  args: { period: periodValidator, today: v.string(), now: v.number() },
  returns: v.union(
    v.null(),
    v.object({
      period: periodValidator,
      start: v.string(),
      end: v.string(),
      stats: statsValidator,
    }),
  ),
  handler: async (ctx, { period, today, now }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    const range = periodOf(period, today)
    const timeZone = await timeZoneOf(ctx, user._id)
    return {
      period,
      ...range,
      stats: await statsFor(ctx, user._id, period, range, timeZone, now),
    }
  },
})
