import { v } from 'convex/values'
import { focusStatsValidator } from '../pomodoro/validators'
import { gradeValidator } from '../stoic/validators'
import type { Infer } from 'convex/values'

export const periodValidator = v.union(
  v.literal('week'),
  v.literal('month'),
  v.literal('year'),
)

export const habitCategoryValidator = v.union(
  v.literal('health'),
  v.literal('fitness'),
  v.literal('learning'),
  v.literal('mindfulness'),
  v.literal('productivity'),
  v.literal('social'),
  v.literal('creative'),
  v.literal('other'),
)

const named = v.object({ title: v.string(), count: v.number() })
const timed = v.object({ title: v.string(), minutes: v.number() })

/** Everything a wrap says about one week or month, worked out once. */
export const statsValidator = v.object({
  tasks: v.object({
    created: v.number(),
    completed: v.number(),
    /** Completed in the period before, for the comparison. */
    completedPrev: v.number(),
    deleted: v.number(),
    /** Todos due in the period, and how many of those are done. */
    due: v.number(),
    dueDone: v.number(),
    /** Completed, by priority. */
    priority: v.object({
      high: v.number(),
      medium: v.number(),
      low: v.number(),
      none: v.number(),
    }),
    highCreated: v.number(),
    highDone: v.number(),
    overdue: v.number(),
    /** Completed todos with a due date, finished by it or after it. */
    onTime: v.number(),
    late: v.number(),
    /** Created todos left in the Inbox or filed in a list. */
    inbox: v.number(),
    filed: v.number(),
    /** The lists with the most completions, busiest first. */
    lists: v.array(
      v.object({ title: v.string(), place: v.string(), count: v.number() }),
    ),
    workspace: v.optional(named),
    subtasksDone: v.number(),
    /** Average subtasks on the todos created in the period. */
    subtasksPerTask: v.number(),
    mostBrokenDown: v.optional(named),
    /** Recurring todos due in the period: occurrences done of those due. */
    series: v.array(
      v.object({ title: v.string(), done: v.number(), due: v.number() }),
    ),
    /** Completions by weekday, Monday first, and by hour of the day. */
    byWeekday: v.array(v.number()),
    byHour: v.array(v.number()),
    /** The due time used most, `HH:mm`. */
    dueTime: v.optional(v.string()),
    /** Median time from creating a todo to finishing it. */
    typicalMinutes: v.optional(v.number()),
    fastest: v.optional(timed),
    slowest: v.optional(timed),
    /** The todo whose due date was pushed later the most times. */
    mostMoved: v.optional(named),
    /** The oldest todo still open, in days. */
    oldestOpen: v.optional(v.object({ title: v.string(), days: v.number() })),
  }),
  habits: v.object({
    checkIns: v.number(),
    checkInsPrev: v.number(),
    active: v.number(),
    /** Check-ins on every day of the period. */
    days: v.array(v.object({ date: v.string(), count: v.number() })),
    byWeekday: v.array(v.number()),
    /** Done of possible days (daily) or weeks (weekly), most consistent first. */
    perHabit: v.array(
      v.object({
        title: v.string(),
        category: habitCategoryValidator,
        done: v.number(),
        possible: v.number(),
        focus: v.boolean(),
      }),
    ),
    categories: v.array(
      v.object({ category: habitCategoryValidator, count: v.number() }),
    ),
    /** The longest run of days in a row within the period. */
    bestStreak: v.optional(named),
    longestEver: v.optional(named),
    /** The habit with the most more check-ins than the period before. */
    mostImproved: v.optional(named),
    focus: v.object({ done: v.number(), possible: v.number() }),
  }),
  /** Habits to break. Absent when there are none, and on older wraps. */
  breaking: v.optional(
    v.object({
      active: v.number(),
      /** Closed days in the period without a slip, across every such habit. */
      cleanDays: v.number(),
      slips: v.number(),
      slipsPrev: v.number(),
      /** Cleanest first; `best` is the longest clean run inside the period. */
      perHabit: v.array(
        v.object({
          title: v.string(),
          clean: v.number(),
          possible: v.number(),
          slips: v.number(),
          best: v.number(),
        }),
      ),
      /** The reasons given for slips, most common first. */
      reasons: v.array(named),
    }),
  ),
  plans: v.object({
    accepted: v.number(),
    denied: v.number(),
    /** Drafts left neither accepted nor discarded. */
    ignored: v.number(),
    /** The most accepted plans on consecutive days. */
    streak: v.number(),
    /** Tasks in accepted plans, done by their day and done at all. */
    planned: v.number(),
    doneOnDay: v.number(),
    done: v.number(),
    deep: v.number(),
    deepHigh: v.number(),
    /** Rest-block habits planned, and checked in on their day. */
    rest: v.number(),
    restDone: v.number(),
  }),
  /** Pomodoro focus time. Absent on older wraps. */
  focus: v.optional(focusStatsValidator),
  /** The daily Stoic challenge. Absent when none was given, and on older wraps. */
  stoic: v.optional(
    v.object({
      given: v.number(),
      done: v.number(),
      skipped: v.number(),
      /** Days with an evening review, and their average grade. */
      reviewed: v.number(),
      average: v.optional(gradeValidator),
      /** The most challenges done on consecutive days. */
      streak: v.number(),
    }),
  ),
  notes: v.object({
    /** Brainstorm ideas that became todos, and how many are done. */
    sent: v.number(),
    finished: v.number(),
    top: v.optional(named),
  }),
})

export const wrapFields = {
  createdBy: v.string(),
  period: periodValidator,
  /** First and last day, `yyyy-MM-dd`, inclusive. */
  start: v.string(),
  end: v.string(),
  generatedAt: v.number(),
  stats: statsValidator,
}

export type Period = Infer<typeof periodValidator>
export type HabitCategory = Infer<typeof habitCategoryValidator>
export type WrapStats = Infer<typeof statsValidator>
