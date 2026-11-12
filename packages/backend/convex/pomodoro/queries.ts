import { paginationOptsValidator } from 'convex/server'
import { v } from 'convex/values'
import { query } from '../_generated/server'
import { authComponent } from '../auth'
import { periodOf, previousOf } from '../wrapped/period'
import { periodValidator } from '../wrapped/validators'
import {
  deepProgress,
  settingsOf,
  settingsRow,
  stateOf,
  timerRow,
} from './model'
import { focusStats } from './stats'
import { focusStatsValidator, settingsFields, timerFields } from './validators'
import { idleTimer } from './timer'
import type { Infer } from 'convex/values'
import type { QueryCtx } from '../_generated/server'

type Period = Infer<typeof periodValidator>

const MAX_SESSIONS = 6000
const MAX_TASK_SESSIONS = 2000
const MAX_DAY_SESSIONS = 200

/** The timer every device draws, and today's first-3-hours progress. */
export const current = query({
  args: { today: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      timer: v.object(timerFields),
      /** Sent back with commands, to tell if they acted on an old state. */
      rev: v.number(),
      settings: v.object(settingsFields),
      deep: v.union(
        v.null(),
        v.object({
          date: v.string(),
          taskId: v.string(),
          title: v.string(),
          done: v.number(),
          target: v.number(),
          left: v.number(),
        }),
      ),
    }),
  ),
  handler: async (ctx, { today }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    return user ? currentFor(ctx, user._id, today) : null
  },
})

/** The statistics page: the week, month or year holding `date`. */
export const stats = query({
  args: { period: periodValidator, date: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      start: v.string(),
      end: v.string(),
      stats: focusStatsValidator,
    }),
  ),
  handler: async (ctx, { period, date }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    return user ? statsFor(ctx, user._id, period, date) : null
  },
})

/** The week, month or year holding `date`, for `owner`. */
export async function statsFor(
  ctx: QueryCtx,
  owner: string,
  period: Period,
  date: string,
) {
  const range = periodOf(period, date)
  const previous = previousOf(period, range.start)
  const sessions = await ctx.db
    .query('pomodoroSessions')
    .withIndex('by_createdBy_and_date', (q) =>
      q
        .eq('createdBy', owner)
        .gte('date', previous.start)
        .lte('date', range.end),
    )
    .take(MAX_SESSIONS)
  const lists = new Map<string, string>()
  for (const session of sessions)
    if (session.listId && !lists.has(session.listId)) {
      const list = await ctx.db.get(session.listId)
      if (list) lists.set(session.listId, list.title)
    }
  return {
    ...range,
    stats: focusStats(sessions, range, previous, (id) => lists.get(id)),
  }
}

/** The focus time on one task, and on its whole series if it repeats. */
export const forTask = query({
  args: { taskId: v.string(), seriesId: v.optional(v.string()) },
  returns: v.object({
    minutes: v.number(),
    pomos: v.number(),
    seriesMinutes: v.number(),
    seriesPomos: v.number(),
  }),
  handler: async (ctx, { taskId, seriesId }) => {
    const empty = { minutes: 0, pomos: 0, seriesMinutes: 0, seriesPomos: 0 }
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return empty
    const owner = user._id
    const sum = (rows: Array<{ focusedMs: number; outcome: string }>) => ({
      minutes: Math.round(rows.reduce((n, s) => n + s.focusedMs, 0) / 60_000),
      pomos: rows.filter((s) => s.outcome === 'completed').length,
    })
    const task = sum(
      await ctx.db
        .query('pomodoroSessions')
        .withIndex('by_createdBy_and_taskId', (q) =>
          q.eq('createdBy', owner).eq('taskId', taskId),
        )
        .take(MAX_TASK_SESSIONS),
    )
    const series = seriesId
      ? sum(
          await ctx.db
            .query('pomodoroSessions')
            .withIndex('by_createdBy_and_seriesId', (q) =>
              q.eq('createdBy', owner).eq('seriesId', seriesId),
            )
            .take(MAX_TASK_SESSIONS),
        )
      : task
    return {
      ...task,
      seriesMinutes: series.minutes,
      seriesPomos: series.pomos,
    }
  },
})

/** Today's cards and timeline, newest first. */
export const today = query({
  args: { today: v.string() },
  handler: async (ctx, { today: date }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    return user ? dayFor(ctx, user._id, date) : null
  },
})

/** The timer every device draws, its settings and the first 3 hours. */
export async function currentFor(ctx: QueryCtx, owner: string, today: string) {
  const settings = settingsOf(await settingsRow(ctx, owner))
  const row = await timerRow(ctx, owner)
  return {
    timer: row ? stateOf(row) : idleTimer(settings),
    rev: row?.rev ?? 0,
    settings,
    deep: await deepProgress(ctx, owner, today, settings),
  }
}

/** One day's focus blocks, newest first. */
export async function dayFor(ctx: QueryCtx, owner: string, date: string) {
  const sessions = await ctx.db
    .query('pomodoroSessions')
    .withIndex('by_createdBy_and_date', (q) =>
      q.eq('createdBy', owner).eq('date', date),
    )
    .order('desc')
    .take(MAX_DAY_SESSIONS)
  return {
    pomos: sessions.filter((s) => s.outcome === 'completed').length,
    minutes: Math.round(
      sessions.reduce((sum, s) => sum + s.focusedMs, 0) / 60_000,
    ),
    sessions,
  }
}

/** The days before today, newest first, a page at a time. */
export const history = query({
  args: { before: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { before, paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return { page: [], isDone: true, continueCursor: '' }
    return ctx.db
      .query('pomodoroSessions')
      .withIndex('by_createdBy_and_date', (q) =>
        q.eq('createdBy', user._id).lt('date', before),
      )
      .order('desc')
      .paginate(paginationOpts)
  },
})
