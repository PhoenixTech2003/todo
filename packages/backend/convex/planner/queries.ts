import { v } from 'convex/values'
import { internalQuery, query } from '../_generated/server'
import { authComponent } from '../auth'
import schema from '../schema'
import { linkFor } from '../notes/model'
import { planFor } from './model'

const planValidator = schema.tables.plans.validator.extend({
  _id: v.id('plans'),
  _creationTime: v.number(),
})

/**
 * Everything the plan page shows. The client passes its own today and
 * tomorrow, since a query cannot read the clock.
 */
export const overview = query({
  args: { today: v.string(), tomorrow: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      settings: v.union(
        v.null(),
        v.object({ time: v.string(), timeZone: v.string() }),
      ),
      connected: v.boolean(),
      today: v.union(v.null(), planValidator),
      tomorrow: v.union(v.null(), planValidator),
    }),
  ),
  handler: async (ctx, { today, tomorrow }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    const settings = await ctx.db
      .query('planSettings')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', user._id))
      .unique()
    const todayPlan = await planFor(ctx, user._id, today)
    return {
      settings: settings
        ? { time: settings.time, timeZone: settings.timeZone }
        : null,
      connected: !!(await linkFor(ctx, user._id)),
      today: todayPlan?.status === 'accepted' ? todayPlan : null,
      tomorrow: await planFor(ctx, user._id, tomorrow),
    }
  },
})

export const planById = internalQuery({
  args: { owner: v.string(), planId: v.id('plans') },
  returns: v.union(v.null(), planValidator),
  handler: async (ctx, { owner, planId }) => {
    const plan = await ctx.db.get(planId)
    return plan?.createdBy === owner ? plan : null
  },
})
