import { ConvexError, v } from 'convex/values'
import { internalMutation, internalQuery } from '../_generated/server'
import { localDay } from '../planner/model'
import { commands } from '../pomodoro/mutations'
import { currentFor, dayFor, statsFor } from '../pomodoro/queries'
import { find } from '../sync/model'
import { periodValidator } from '../wrapped/validators'
import { timeZoneOf } from '../wrapped/model'
import { clockOf } from './model'
import type { Doc } from '../_generated/dataModel'
import type { MutationCtx, QueryCtx } from '../_generated/server'

/**
 * The pomodoro timer for MCP agents: the same timer every device draws, run
 * through the commands the app's screens send.
 */

const owner = v.string()

const minutes = (ms: number) => Math.round(ms / 6_000) / 10

async function today(ctx: QueryCtx, owner: string) {
  const timeZone = await timeZoneOf(ctx, owner)
  return { timeZone, date: localDay(timeZone, Date.now()) }
}

export const timer = internalQuery({
  args: { owner },
  handler: async (ctx, { owner }) => {
    const { timeZone, date } = await today(ctx, owner)
    const { timer, settings, deep } = await currentFor(ctx, owner, date)
    const left =
      timer.status === 'running' && timer.endsAt !== undefined
        ? timer.endsAt - Date.now()
        : timer.status === 'paused'
          ? (timer.remainingMs ?? timer.durationMs)
          : timer.durationMs
    const day = await dayFor(ctx, owner, date)
    return {
      phase: timer.phase,
      // waiting: a phase ended and the next one waits to be started.
      status: timer.status,
      task: timer.task ?? null,
      countsTowardsFirstHours: !!timer.planDate,
      minutesLeft: minutes(Math.max(0, left)),
      endsAt:
        timer.status === 'running' && timer.endsAt !== undefined
          ? clockOf(timer.endsAt, timeZone)
          : null,
      pomosThisRound: timer.cycleCount,
      settings,
      firstHours: deep,
      today: { pomos: day.pomos, minutes: day.minutes },
    }
  },
})

export const stats = internalQuery({
  args: { owner, period: periodValidator, date: v.optional(v.string()) },
  handler: async (ctx, { owner, period, date }) => {
    const { stats, ...range } = await statsFor(
      ctx,
      owner,
      period,
      date ?? (await today(ctx, owner)).date,
    )
    // The hour and weekday histograms are for the app's charts.
    const { byHour, byWeekday, ...rest } = stats
    return { ...range, ...rest }
  },
})

/** A todo or subtask the timer can count towards, by its local ID. */
async function linkFor(ctx: MutationCtx, owner: string, taskId?: string) {
  if (!taskId) return {}
  const todo = (await find(ctx, 'todos', owner, taskId)) as Doc<'todos'> | null
  const part = todo
    ? null
    : ((await find(ctx, 'subTasks', owner, taskId)) as Doc<'subTasks'> | null)
  const row = todo ?? part
  if (!row || row.deleted)
    throw new ConvexError('No task or subtask with that ID')
  if (todo?.status === 'completed' || part?.completed)
    throw new ConvexError('That task is already done')
  const { date } = await today(ctx, owner)
  const { deep } = await currentFor(ctx, owner, date)
  return {
    task: { id: taskId, title: row.title },
    // Today's first-3-hours task counts towards them, as the app offers.
    planDate: deep?.taskId === taskId ? date : undefined,
  }
}

export const start = internalMutation({
  args: { owner, taskId: v.optional(v.string()) },
  handler: async (ctx, { owner, taskId }) =>
    commands.start(ctx, owner, await linkFor(ctx, owner, taskId)),
})

export const control = internalMutation({
  args: {
    owner,
    action: v.union(
      v.literal('pause'),
      v.literal('resume'),
      v.literal('skip'),
      v.literal('stop'),
    ),
  },
  handler: async (ctx, { owner, action }) => commands[action](ctx, owner, {}),
})

export const assign = internalMutation({
  args: { owner, taskId: v.union(v.string(), v.null()) },
  handler: async (ctx, { owner, taskId }) =>
    commands.assign(ctx, owner, await linkFor(ctx, owner, taskId ?? undefined)),
})

export const updateSettings = internalMutation({
  args: {
    owner,
    focusMinutes: v.optional(v.number()),
    shortBreakMinutes: v.optional(v.number()),
    longBreakMinutes: v.optional(v.number()),
    longBreakEvery: v.optional(v.number()),
    autoStartBreaks: v.optional(v.boolean()),
    autoStartFocus: v.optional(v.boolean()),
    sound: v.optional(v.boolean()),
    quotes: v.optional(v.boolean()),
    favouriteQuotesOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, { owner, ...edit }) => {
    const { settings } = await currentFor(
      ctx,
      owner,
      (await today(ctx, owner)).date,
    )
    const changes = Object.fromEntries(
      Object.entries(edit).filter(([, value]) => value !== undefined),
    )
    await commands.updateSettings(ctx, owner, { ...settings, ...changes })
  },
})
