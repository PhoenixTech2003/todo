import { v } from 'convex/values'
import type { Infer } from 'convex/values'

export const phaseValidator = v.union(
  v.literal('focus'),
  v.literal('shortBreak'),
  v.literal('longBreak'),
)

export const taskValidator = v.object({ id: v.string(), title: v.string() })

export const timerFields = {
  phase: phaseValidator,
  status: v.union(
    v.literal('idle'),
    v.literal('running'),
    v.literal('paused'),
    v.literal('waiting'),
  ),
  durationMs: v.number(),
  endsAt: v.optional(v.number()),
  remainingMs: v.optional(v.number()),
  startedAt: v.optional(v.number()),
  cycleCount: v.number(),
  focusEndedAt: v.optional(v.number()),
  task: v.optional(taskValidator),
  planDate: v.optional(v.string()),
}

export const settingsFields = {
  focusMinutes: v.number(),
  shortBreakMinutes: v.number(),
  longBreakMinutes: v.number(),
  longBreakEvery: v.number(),
  autoStartBreaks: v.boolean(),
  autoStartFocus: v.boolean(),
  sound: v.boolean(),
  /** Absent on settings saved before quotes, which then show. */
  quotes: v.optional(v.boolean()),
  favouriteQuotesOnly: v.optional(v.boolean()),
}

/** Focus time over a week, month or year; also what a wrap keeps of it. */
export const focusStatsValidator = v.object({
  minutes: v.number(),
  pomos: v.number(),
  /** Blocks stopped or skipped before their time was up. */
  stopped: v.number(),
  /** The period before, for the comparison. */
  minutesPrev: v.number(),
  activeDays: v.number(),
  /** The most days in a row with focus time. */
  streak: v.number(),
  /** Minutes on every day of the period. */
  days: v.array(v.object({ date: v.string(), minutes: v.number() })),
  /** Minutes by hour of the day, and by weekday, Monday first. */
  byHour: v.array(v.number()),
  byWeekday: v.array(v.number()),
  /** Where the time went, most first. A repeating task counts as one. */
  tasks: v.array(
    v.object({ title: v.string(), minutes: v.number(), pomos: v.number() }),
  ),
  lists: v.array(v.object({ title: v.string(), minutes: v.number() })),
  /** Focus with no task chosen. */
  unassignedMinutes: v.number(),
  /** Days tracked against the first 3 hours, and those that reached the goal. */
  deepDays: v.number(),
  deepHit: v.number(),
})

export type FocusStats = Infer<typeof focusStatsValidator>
