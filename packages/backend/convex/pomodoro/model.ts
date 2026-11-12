import { formatInTimeZone } from 'date-fns-tz'
import { internal } from '../_generated/api'
import { timeZoneOf } from '../wrapped/model'
import { planFor } from '../planner/model'
import { find } from '../sync/model'
import {
  DEFAULT_SETTINGS,
  MIN_SESSION_MS,
  firstHoursPomos,
  focusedMs,
  taskDone,
} from './timer'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import type { Doc } from '../_generated/dataModel'
import type { PomodoroSettings, TimerState, TimerTask } from './timer'

export const settingsRow = (ctx: QueryCtx, owner: string) =>
  ctx.db
    .query('pomodoroSettings')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()

export const timerRow = (ctx: QueryCtx, owner: string) =>
  ctx.db
    .query('pomodoros')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()

export function settingsOf(
  row: Doc<'pomodoroSettings'> | null,
): PomodoroSettings {
  if (!row) return DEFAULT_SETTINGS
  const { _id, _creationTime, createdBy, ...settings } = row
  return settings
}

export function stateOf(row: Doc<'pomodoros'>): TimerState {
  const {
    _id,
    _creationTime,
    createdBy,
    changedAt,
    rev,
    changedBy,
    job,
    ...state
  } = row
  return state
}

/** Saves a timer's new state and books the moment its phase ends. */
export async function saveTimer(
  ctx: MutationCtx,
  owner: string,
  row: Doc<'pomodoros'> | null,
  state: TimerState,
  /** Left out if the timer's clock didn't move. A phase ending isn't a command. */
  move?: { at: number; device?: string; command?: boolean },
) {
  if (row?.job) {
    const scheduled = await ctx.db.system.get(row.job)
    if (scheduled?.state.kind === 'pending') await ctx.scheduler.cancel(row.job)
  }
  const fields = {
    ...emptyTimer,
    ...state,
    ...(move && {
      changedAt: move.at,
      changedBy: move.device,
      rev: (row?.rev ?? 0) + (move.command === false ? 0 : 1),
    }),
  }
  const id = row
    ? (await ctx.db.patch(row._id, { ...fields, job: undefined }), row._id)
    : await ctx.db.insert('pomodoros', { createdBy: owner, ...fields })
  if (state.status === 'running' && state.endsAt !== undefined)
    await ctx.db.patch(id, {
      job: await ctx.scheduler.runAt(
        state.endsAt,
        internal.pomodoro.mutations.fire,
        { timerId: id, endsAt: state.endsAt },
      ),
    })
}

/** Clears what a new state leaves out, since a patch keeps absent fields. */
const emptyTimer = {
  endsAt: undefined,
  remainingMs: undefined,
  startedAt: undefined,
  task: undefined,
  planDate: undefined,
  focusEndedAt: undefined,
}

/**
 * What a timer's task ID refers to: a todo, or a subtask with the todo it
 * belongs to, for where its time goes and whether it's done.
 */
async function taskOf(ctx: QueryCtx, owner: string, id: string) {
  const todo = (await find(ctx, 'todos', owner, id)) as Doc<'todos'> | null
  if (todo)
    return { todo, done: todo.status === 'completed', title: todo.title }
  const part = (await find(
    ctx,
    'subTasks',
    owner,
    id,
  )) as Doc<'subTasks'> | null
  if (!part) return null
  return {
    todo: await ctx.db.get(part.todoId),
    done: part.completed,
    title: part.title,
    subtask: true,
  }
}

/** What a timer may be pointed at: a task finished elsewhere doesn't count. */
export async function openTask(
  ctx: QueryCtx,
  owner: string,
  link: { task?: TimerTask; planDate?: string },
) {
  const task = link.task ? await taskOf(ctx, owner, link.task.id) : null
  return task?.done ? {} : link
}

/** Records a focus block's time. False starts and breaks leave no trace. */
export async function logSession(
  ctx: MutationCtx,
  owner: string,
  state: TimerState,
  settings: PomodoroSettings,
  outcome: 'completed' | 'stoppedEarly',
  at: number,
) {
  const worked = focusedMs(state, at)
  if (
    state.phase !== 'focus' ||
    state.startedAt === undefined ||
    worked < Math.min(MIN_SESSION_MS, state.durationMs)
  )
    return
  const timeZone = await timeZoneOf(ctx, owner)
  const task = state.task ? await taskOf(ctx, owner, state.task.id) : null
  const todo = task?.todo
  await ctx.db.insert('pomodoroSessions', {
    createdBy: owner,
    taskId: state.task?.id,
    taskTitle: task?.title ?? state.task?.title,
    // A task deleted or moved later keeps the time where it was spent.
    listId: todo?.listId,
    // A subtask is done once, so its time is its own, not its series'.
    seriesId: task?.subtask
      ? undefined
      : (todo?.seriesId ??
        (todo?.recurrence ? (todo.clientId ?? todo._id) : undefined)),
    planDate: state.planDate,
    planTarget: state.planDate ? firstHoursPomos(settings) : undefined,
    startedAt: state.startedAt,
    endedAt: at,
    date: formatInTimeZone(state.startedAt, timeZone, 'yyyy-MM-dd'),
    timeZone,
    focusedMs: worked,
    outcome,
  })
}

/** Ends the timer's run on a finished task, whichever ID it knows it by. */
export async function endTimerOnTask(
  ctx: MutationCtx,
  owner: string,
  taskIds: Array<string | undefined>,
  at: number,
) {
  const row = await timerRow(ctx, owner)
  if (!row?.task || !taskIds.includes(row.task.id)) return
  const settings = settingsOf(await settingsRow(ctx, owner))
  const state = stateOf(row)
  await logSession(ctx, owner, state, settings, 'stoppedEarly', at)
  await saveTimer(ctx, owner, row, taskDone(state, settings, at), { at })
}

const MAX_DAY_SESSIONS = 200

/** The day's first-3-hours task and how far along it is. */
export async function deepProgress(
  ctx: QueryCtx,
  owner: string,
  date: string,
  settings: PomodoroSettings,
) {
  const plan = await planFor(ctx, owner, date)
  if (plan?.status !== 'accepted') return null
  const candidate = plan.candidates.find((c) => c.key === plan.deep[0])
  const taskId = candidate?.subTaskId ?? candidate?.todoId
  if (!candidate || !taskId) return null
  const sessions = await ctx.db
    .query('pomodoroSessions')
    .withIndex('by_createdBy_and_planDate', (q) =>
      q.eq('createdBy', owner).eq('planDate', date),
    )
    .take(MAX_DAY_SESSIONS)
  const done = sessions.filter((s) => s.outcome === 'completed').length
  const target = firstHoursPomos(settings)
  return {
    date,
    taskId,
    title: candidate.title,
    done,
    target,
    left: Math.max(0, target - done),
  }
}
