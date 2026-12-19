import { v } from 'convex/values'
import { internalMutation, mutation } from '../_generated/server'
import { internal } from '../_generated/api'
import { authComponent } from '../auth'
import { localDay, nextRunAt } from '../planner/model'
import { challengeOf } from './challenges'
import { dayOf, startDay, stoicCommands } from './model'
import { gradeValidator, stoicStatusValidator } from './validators'
import type { MutationCtx } from '../_generated/server'

const me = async (ctx: MutationCtx) =>
  (await authComponent.getAuthUser(ctx))._id

export const start = mutation({
  args: { date: v.string() },
  returns: v.null(),
  handler: async (ctx, { date }) => {
    await startDay(ctx, await me(ctx), date)
    return null
  },
})

export const setStatus = mutation({
  args: { date: v.string(), status: stoicStatusValidator },
  returns: v.null(),
  handler: async (ctx, { date, status }) => {
    await stoicCommands.setStatus(ctx, await me(ctx), date, status)
    return null
  },
})

export const reroll = mutation({
  args: { date: v.string() },
  returns: v.null(),
  handler: async (ctx, { date }) => {
    await stoicCommands.reroll(ctx, await me(ctx), date)
    return null
  },
})

export const review = mutation({
  args: {
    date: v.string(),
    grade: v.optional(gradeValidator),
    journal: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { date, ...review }) => {
    await stoicCommands.review(ctx, await me(ctx), date, review)
    return null
  },
})

export const saveTimes = mutation({
  args: { morning: v.optional(v.string()), evening: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, times) => {
    await stoicCommands.saveTimes(ctx, await me(ctx), times)
    return null
  },
})

export const setEnabled = mutation({
  args: { challengeId: v.string(), enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { challengeId, enabled }) => {
    await stoicCommands.setEnabled(ctx, await me(ctx), challengeId, enabled)
    return null
  },
})

const BATCH = 50

/**
 * Every 15 minutes: the morning push with the day's challenge, and the
 * evening nudge to grade the day, for those whose time has come.
 */
export const runDue = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now()
    const mornings = await ctx.db
      .query('stoicSettings')
      .withIndex('by_nextMorningAt', (q) => q.lte('nextMorningAt', now))
      .take(BATCH)
    for (const settings of mornings) {
      const date = localDay(settings.timeZone, now)
      const day = await startDay(ctx, settings.createdBy, date)
      const challenge = challengeOf(day.challengeId)
      if (day.status === 'pending' && challenge)
        await ctx.scheduler.runAfter(0, internal.notifications.push.send, {
          owner: settings.createdBy,
          title: 'Today’s Stoic challenge',
          body: challenge.text,
          categoryId: 'stoic',
          data: { stoic: 'challenge', stoicDate: date },
        })
      await ctx.db.patch(settings._id, {
        nextMorningAt: nextRunAt(settings.morning, settings.timeZone, now),
      })
    }
    const evenings = await ctx.db
      .query('stoicSettings')
      .withIndex('by_nextEveningAt', (q) => q.lte('nextEveningAt', now))
      .take(BATCH)
    for (const settings of evenings) {
      const date = localDay(settings.timeZone, now)
      const day = await dayOf(ctx, settings.createdBy, date)
      if (day && day.reviewedAt === undefined)
        await ctx.scheduler.runAfter(0, internal.notifications.push.send, {
          owner: settings.createdBy,
          title: 'How did today’s tests go?',
          body: 'Grade your day and note its setbacks.',
          categoryId: 'stoic',
          data: { stoic: 'review', stoicDate: date },
        })
      await ctx.db.patch(settings._id, {
        nextEveningAt: nextRunAt(settings.evening, settings.timeZone, now),
      })
    }
    if (mornings.length === BATCH || evenings.length === BATCH)
      await ctx.scheduler.runAfter(0, internal.stoic.mutations.runDue, {})
    return null
  },
})
