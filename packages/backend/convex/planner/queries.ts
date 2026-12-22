import { v } from 'convex/values'
import { internalQuery, query } from '../_generated/server'
import { authComponent } from '../auth'
import schema from '../schema'
import { linkFor } from '../notes/model'
import { liveTasks, planFor, withLiveTodos } from './model'
import { planStatusValidator } from './validators'
import type { QueryCtx } from '../_generated/server'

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
    return user ? planOverview(ctx, user._id, today, tomorrow) : null
  },
})

/** The plan page for `owner`; also what MCP agents read. */
export async function planOverview(ctx: QueryCtx, owner: string, today: string, tomorrow: string) {
  const settings = await ctx.db
    .query('planSettings')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()
  const plans = [await planFor(ctx, owner, today), await planFor(ctx, owner, tomorrow)]
  // Without a plan to bring up to date, no task needs reading.
  const tasks = plans.some((plan) => plan && plan.status !== 'denied')
    ? await liveTasks(ctx, owner)
    : undefined
  return {
    settings: settings
      ? { time: settings.time, timeZone: settings.timeZone }
      : null,
    connected: !!(await linkFor(ctx, owner)),
    today: await withLiveTodos(ctx, plans[0], tasks),
    tomorrow: await withLiveTodos(ctx, plans[1], tasks),
  }
}

/** How far along both days' plans are, for a link to the plan page. */
export const statuses = query({
  args: { today: v.string(), tomorrow: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      today: v.union(v.null(), planStatusValidator),
      tomorrow: v.union(v.null(), planStatusValidator),
    }),
  ),
  handler: async (ctx, { today, tomorrow }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    return {
      today: (await planFor(ctx, user._id, today))?.status ?? null,
      tomorrow: (await planFor(ctx, user._id, tomorrow))?.status ?? null,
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
