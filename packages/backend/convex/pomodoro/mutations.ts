import { ConvexError, v } from 'convex/values'
import { internalMutation, mutation } from '../_generated/server'
import { internal } from '../_generated/api'
import { authComponent } from '../auth'
import {
  deepProgress,
  endTimerOnTask,
  logSession,
  openTask,
  saveTimer,
  settingsOf,
  settingsRow,
  stateOf,
  timerRow,
} from './model'
import { settingsFields, taskValidator } from './validators'
import {
  LIMITS,
  PHASE_LABEL,
  durationOf,
  finish,
  idleTimer,
  pause as pauseTimer,
  resume as resumeTimer,
  skip as skipTimer,
  start as startTimer,
} from './timer'
import type { MutationCtx } from '../_generated/server'
import type { Doc } from '../_generated/dataModel'

/** How far back a command queued while offline may date itself. */
const MAX_OFFLINE_MS = 60 * 60 * 1000
/**
 * Commands carry when they were made, so one queued while offline takes
 * effect from that moment. A device's clock is only trusted so far. A command
 * made before the timer's last move lost the race to another device, so it
 * takes effect now: backdating it would take time off the phase.
 */
const whenOf = (at: number | undefined, row: Doc<'pomodoros'> | null) => {
  const now = Date.now()
  if (at === undefined || at < (row?.changedAt ?? 0)) return now
  return Math.min(now, Math.max(now - MAX_OFFLINE_MS, at))
}

async function load(ctx: MutationCtx) {
  const { _id: owner } = await authComponent.getAuthUser(ctx)
  const settings = settingsOf(await settingsRow(ctx, owner))
  const row = await timerRow(ctx, owner)
  return {
    owner,
    settings,
    row,
    state: row ? stateOf(row) : idleTimer(settings),
  }
}

/** The server's clock, so a device with a wrong one still counts down right. */
export const serverNow = mutation({
  args: {},
  returns: v.number(),
  handler: async () => Date.now(),
})

/** What a device saw when it made a command. Older builds send neither. */
const seen = {
  at: v.optional(v.number()),
  base: v.optional(v.number()),
  device: v.optional(v.string()),
}
type Seen = { at?: number; base?: number; device?: string }

/**
 * A device waking up can act on a timer that has since moved on, from a tap on
 * an old screen or a queued command. Everyone else's clock stays as it is, and
 * that device catches up instead. Its own queue may build on its own commands.
 */
function outdated(row: Doc<'pomodoros'> | null, { at, base, device }: Seen) {
  if (!row || base === undefined || row.changedBy === device) return false
  return (
    (row.rev ?? 0) !== base || (at !== undefined && at < (row.changedAt ?? 0))
  )
}

export const start = mutation({
  args: {
    ...seen,
    task: v.optional(taskValidator),
    /** The day whose first 3 hours this counts towards. */
    planDate: v.optional(v.string()),
  },
  handler: async (ctx, { task, planDate, ...command }) => {
    const { owner, settings, row, state } = await load(ctx)
    if (outdated(row, command)) return
    const at = whenOf(command.at, row)
    // Whatever was under way ends here; its time still counts.
    await logSession(ctx, owner, state, settings, 'stoppedEarly', at)
    await saveTimer(
      ctx,
      owner,
      row,
      startTimer(state, settings, at, await openTask(ctx, owner, { task, planDate })),
      { at, device: command.device },
    )
  },
})

export const pause = mutation({
  args: seen,
  handler: async (ctx, command) => {
    const { owner, row, state } = await load(ctx)
    if (outdated(row, command)) return
    const at = whenOf(command.at, row)
    await saveTimer(ctx, owner, row, pauseTimer(state, at), {
      at,
      device: command.device,
    })
  },
})

export const resume = mutation({
  args: seen,
  handler: async (ctx, command) => {
    const { owner, settings, row, state } = await load(ctx)
    if (outdated(row, command)) return
    const at = whenOf(command.at, row)
    await saveTimer(ctx, owner, row, resumeTimer(state, settings, at), {
      at,
      device: command.device,
    })
  },
})

export const skip = mutation({
  args: seen,
  handler: async (ctx, command) => {
    const { owner, settings, row, state } = await load(ctx)
    if (outdated(row, command)) return
    const at = whenOf(command.at, row)
    await logSession(ctx, owner, state, settings, 'stoppedEarly', at)
    await saveTimer(ctx, owner, row, skipTimer(state, settings, at), {
      at,
      device: command.device,
    })
  },
})

export const stop = mutation({
  args: seen,
  handler: async (ctx, command) => {
    const { owner, settings, row, state } = await load(ctx)
    if (outdated(row, command)) return
    const at = whenOf(command.at, row)
    await logSession(ctx, owner, state, settings, 'stoppedEarly', at)
    await saveTimer(ctx, owner, row, idleTimer(settings), {
      at,
      device: command.device,
    })
  },
})

/** A device saw the timer's task done: shows at once there, even offline. */
export const endTask = mutation({
  args: { ...seen, taskId: v.string() },
  handler: async (ctx, { taskId, ...command }) => {
    const { owner, row } = await load(ctx)
    if (outdated(row, command)) return
    await endTimerOnTask(ctx, owner, [taskId], whenOf(command.at, row))
  },
})

/** Changes what the block counts towards; all of it goes to the task it ends on. */
export const assign = mutation({
  args: {
    task: v.optional(taskValidator),
    planDate: v.optional(v.string()),
  },
  handler: async (ctx, { task, planDate }) => {
    const { owner, row, state } = await load(ctx)
    await saveTimer(ctx, owner, row, {
      ...state,
      task: undefined,
      planDate: undefined,
      ...(await openTask(ctx, owner, { task, planDate })),
    })
  },
})

export const updateSettings = mutation({
  args: settingsFields,
  handler: async (ctx, args) => {
    const { owner, row, state } = await load(ctx)
    for (const [field, { min, max }] of Object.entries(LIMITS)) {
      const value = args[field as keyof typeof LIMITS]
      if (!Number.isInteger(value) || value < min || value > max)
        throw new ConvexError(`Keep that between ${min} and ${max}.`)
    }
    const existing = await settingsRow(ctx, owner)
    if (existing) await ctx.db.patch(existing._id, args)
    else await ctx.db.insert('pomodoroSettings', { createdBy: owner, ...args })
    // A phase under way keeps its length; one not yet begun takes the new one.
    if (row && (state.status === 'idle' || state.status === 'waiting'))
      await saveTimer(ctx, owner, row, {
        ...state,
        durationMs: durationOf(state.phase, args),
      })
  },
})

/** A phase's time is up: log it, move on and tell the phone. */
export const fire = internalMutation({
  args: { timerId: v.id('pomodoros'), endsAt: v.number() },
  handler: async (ctx, { timerId, endsAt }) => {
    const row = await ctx.db.get(timerId)
    // Paused, skipped or restarted since this run was booked.
    if (!row || row.status !== 'running' || row.endsAt !== endsAt) return
    const owner = row.createdBy
    const settings = settingsOf(await settingsRow(ctx, owner))
    const state = stateOf(row)
    await logSession(ctx, owner, state, settings, 'completed', endsAt)
    const next = finish(state, settings, endsAt)
    await saveTimer(ctx, owner, row, next, { at: endsAt, command: false })

    const nextLabel = `${PHASE_LABEL[next.phase].toLowerCase()} of ${durationOf(next.phase, settings) / 60_000} minutes`
    let body = `Next, a ${nextLabel}.`
    if (state.phase === 'focus' && state.planDate) {
      const deep = await deepProgress(ctx, owner, state.planDate, settings)
      if (deep)
        body = deep.left
          ? `${deep.done} of ${deep.target} for your first 3 hours, ${deep.left} left.`
          : `That's your first 3 hours done: ${deep.done} of ${deep.target}.`
    }
    await ctx.scheduler.runAfter(0, internal.notifications.push.send, {
      owner,
      title:
        state.phase === 'focus'
          ? state.task
            ? `Focus done · ${state.task.title}`
            : 'Focus block done'
          : 'Break’s over',
      body: state.phase === 'focus' ? body : 'Ready for the next pomodoro?',
      categoryId: 'pomodoro',
      data: { pomodoro: 'true' },
    })
  },
})
