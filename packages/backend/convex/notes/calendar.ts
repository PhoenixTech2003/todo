import { v } from 'convex/values'
import { internal } from '../_generated/api'
import { internalMutation, query } from '../_generated/server'
import { authComponent } from '../auth'
import { entryRow } from './model'
import { priorityValidator } from '../planner/validators'
import { noteCalendarTaskValidator, noteListTaskValidator } from './validators'
import type { Doc } from '../_generated/dataModel'
import type { Kind } from '../sync/model'
import type { MutationCtx } from '../_generated/server'

/**
 * The two calendars stay live by mirroring: after a write each app sends the
 * other a snapshot of what it has due, which the other keeps and serves with
 * a reactive query.
 */

/** The first day of last month: due dates before it are not mirrored. */
export function calendarStart(now = new Date()) {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  return start.toISOString().slice(0, 10)
}

/** The fields of each kind that Notes' calendar shows or places a task by. */
const SHOWN: Partial<Record<Kind, Array<string>>> = {
  workspace: ['title'],
  lists: ['title', 'workspaceId'],
  todos: ['title', 'dueDate', 'dueTime', 'priority', 'listId'],
  subTasks: ['title', 'dueDate', 'dueTime', 'priority', 'todoId'],
}
type Openness = { deleted?: boolean; completed?: boolean; status?: string }
const isOpen = (row: Openness) =>
  !row.deleted && !row.completed && row.status !== 'completed'

/**
 * Whether a write changed what `dueTodosFor` gives Notes, so that habits,
 * undated tasks and other writes it never shows don't send a snapshot.
 */
export async function changesCalendar(
  ctx: MutationCtx,
  kind: Kind,
  before: Doc<Kind> | null,
  after: Doc<Kind>,
) {
  const shown = SHOWN[kind]
  if (!shown) return false
  const was = before as Record<string, unknown> | null
  const now = after as Record<string, unknown>
  const isTask = kind === 'todos' || kind === 'subTasks'
  // A new list or workspace has nothing in it yet.
  if (!was) return isTask && isOpen(now) && !!now.dueDate
  if (
    isOpen(was) === isOpen(now) &&
    !!was.recurrence === !!now.recurrence &&
    // Silencing hides its subtasks even where its own day stays put.
    !!was.silence === !!now.silence &&
    shown.every((field) => was[field] === now[field])
  )
    return false
  if (!isTask) return true
  if (!isOpen(was) && !isOpen(now)) return false
  if (was.dueDate || now.dueDate) return true
  if (kind === 'subTasks') return false
  // An undated todo still names and places its dated subtasks.
  const subTasks = await ctx.db
    .query('subTasks')
    .withIndex('by_todo_id', (q) => q.eq('todoId', after._id as Doc<'todos'>['_id']))
    .collect()
  return subTasks.some((subTask) => isOpen(subTask) && !!subTask.dueDate)
}

/** How long a snapshot waits, so a run of edits is read and sent once. */
const PUSH_DELAY_MS = 10_000

/**
 * Sends Notes a fresh snapshot a moment after a write. Writes made before it
 * goes share it; one made while it is being sent queues the next.
 */
export async function queueCalendarPush(ctx: MutationCtx, owner: string) {
  const link = await ctx.db
    .query('notesLinks')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()
  if (!link?.connectedAt) return
  if (link.calendarPushId) {
    const job = await ctx.db.system.get(link.calendarPushId)
    if (job?.state.kind === 'pending') return
  }
  const calendarPushId = await ctx.scheduler.runAfter(
    PUSH_DELAY_MS,
    internal.notes.actions.pushCalendar,
    { owner, attempt: 0 },
  )
  await ctx.db.patch(link._id, { calendarPushId })
}

/** Keeps the snapshot Notes sent, unless a newer one already arrived. */
export const storeNoteCalendar = internalMutation({
  args: {
    owner: v.string(),
    tasks: v.array(noteCalendarTaskValidator),
    listTasks: v.optional(v.array(noteListTaskValidator)),
    takenAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { owner, tasks, listTasks, takenAt }) => {
    const current = await ctx.db
      .query('noteCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    if (!current)
      await ctx.db.insert('noteCalendars', { createdBy: owner, tasks, listTasks, syncedAt: takenAt })
    else if (current.syncedAt <= takenAt)
      await ctx.db.patch(current._id, { tasks, listTasks, syncedAt: takenAt })
    return null
  },
})

/**
 * Notes' open brainstorming tasks, live; null until the first snapshot
 * arrives. Each carries the list its note sends to, empty when it names none.
 */
export const noteCalendar = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      tasks: v.array(
        v.object({ ...noteCalendarTaskValidator.fields, listId: v.string(), priority: priorityValidator }),
      ),
      syncedAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    const snapshot = await ctx.db
      .query('noteCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', user._id))
      .unique()
    if (!snapshot) return null
    const lists = new Map(
      (snapshot.listTasks ?? []).map((task) => [`${task.noteId}:${task.entryId}`, task]),
    )
    const tasks = []
    for (const task of snapshot.tasks) {
      const listTask = lists.get(`${task.noteId}:${task.entryId}`)
      const listId = listTask?.listId ?? ''
      // Older snapshots carry priority only on the list tasks.
      const priority = task.priority ?? listTask?.priority ?? 'none'
      // Transferred here already, before Notes' next snapshot says so.
      const row = await entryRow(ctx, user._id, task.entryId)
      const todo = row?.todoId ? await ctx.db.get(row.todoId) : null
      if (!todo || todo.deleted) tasks.push({ ...task, listId, priority })
    }
    return { tasks, syncedAt: snapshot.syncedAt }
  },
})
