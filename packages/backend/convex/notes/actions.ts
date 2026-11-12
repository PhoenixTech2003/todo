import { ConvexError, v } from 'convex/values'
import type { Infer } from 'convex/values'
import { action, internalAction } from '../_generated/server'
import { internal } from '../_generated/api'
import { authComponent } from '../auth'
import {
  notesApiUrl,
  notesAppUrl,
  secret,
  sha256,
  taskEntryValidator,
  transferredValidator,
} from './model'
import { calendarStart } from './calendar'
import type { ActionCtx } from '../_generated/server'
import { noteTasksValidator } from '../planner/model'
import type { NoteTasks } from '../planner/model'
import type { Priority } from '../planner/validators'

/**
 * Approves Notes' request to connect: To-do issues a one-time code and sends
 * the browser back to Notes, which trades the code for its token.
 */
export const approveConnect = action({
  args: { state: v.string() },
  returns: v.string(),
  handler: async (ctx, { state }) => {
    const user = await authComponent.getAuthUser(ctx)
    const app = notesAppUrl()
    if (!app) throw new ConvexError('Connecting to Notes is not set up yet')
    if (!/^[\w-]{16,128}$/.test(state))
      throw new ConvexError('This connection link is broken. Start again from Notes.')
    const code = secret()
    await ctx.runMutation(internal.notes.mutations.storeConnect, {
      owner: user._id,
      state,
      codeHash: await sha256(code),
    })
    const url = new URL('/connect/todo', app)
    url.searchParams.set('code', code)
    url.searchParams.set('state', state)
    return url.toString()
  },
})

export const disconnect = action({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await authComponent.getAuthUser(ctx)
    await callNotes(ctx, user._id, '/todo/disconnect', {}).catch(() => null)
    await ctx.runMutation(internal.notes.mutations.forget, { owner: user._id })
    return null
  },
})

/** Sends a request to Notes as `owner`; null when they are not connected. */
export async function callNotes(
  ctx: ActionCtx,
  owner: string,
  path: string,
  body: unknown,
): Promise<unknown> {
  const api = notesApiUrl()
  const token = await ctx.runQuery(internal.notes.queries.notesToken, { owner })
  if (!api || !token) return null
  const response = await fetch(new URL(path, api), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  if (response.status === 401) {
    // Notes no longer knows this connection.
    await ctx.runMutation(internal.notes.mutations.forget, { owner })
    return null
  }
  if (!response.ok)
    throw new Error(`Notes answered ${response.status}: ${await response.text()}`)
  return response.json()
}

const MAX_ATTEMPTS = 8
/** 30s, 1m, 2m … about two hours in all. */
const retryDelay = (attempt: number) => 30_000 * 2 ** attempt

export const pushCompletion = internalAction({
  args: {
    owner: v.string(),
    noteId: v.string(),
    entryId: v.string(),
    completed: v.boolean(),
    attempt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { attempt, owner, ...body } = args
    try {
      await callNotes(ctx, owner, '/todo/completed', body)
    } catch (error) {
      if (attempt + 1 >= MAX_ATTEMPTS) throw error
      await ctx.scheduler.runAfter(
        retryDelay(attempt),
        internal.notes.actions.pushCompletion,
        { ...args, attempt: attempt + 1 },
      )
    }
    return null
  },
})

const linkValidator = v.object({
  workspaceId: v.string(),
  workspaceTitle: v.string(),
  listId: v.string(),
  listTitle: v.string(),
})

/** Marks tasks the plan sent to To-do as transferred in their note. */
export const pushTransferred = internalAction({
  args: {
    owner: v.string(),
    noteId: v.string(),
    items: v.array(transferredValidator),
    link: v.optional(linkValidator),
    attempt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { attempt, owner, ...body } = args
    try {
      await callNotes(ctx, owner, '/todo/transferred', body)
    } catch (error) {
      if (attempt + 1 >= MAX_ATTEMPTS) throw error
      await ctx.scheduler.runAfter(
        retryDelay(attempt),
        internal.notes.actions.pushTransferred,
        { ...args, attempt: attempt + 1 },
      )
    }
    return null
  },
})

const noteTaskValidator = v.object({
  noteId: v.string(),
  noteTitle: v.string(),
  entryId: v.string(),
  title: v.string(),
  dueDate: v.string(),
  dueTime: v.string(),
})

/** Brainstorming tasks in Notes due from one day to another; none when not connected. */
export const noteCalendar = action({
  args: { from: v.string(), to: v.string() },
  returns: v.array(noteTaskValidator),
  handler: async (ctx, args) =>
    noteCalendarFor(ctx, (await authComponent.getAuthUser(ctx))._id, args),
})

export async function noteCalendarFor(ctx: ActionCtx, owner: string, args: { from: string; to: string }) {
  const body = (await callNotes(ctx, owner, '/todo/calendar', args)) as {
    tasks?: Array<Infer<typeof noteTaskValidator>>
  } | null
  return body?.tasks ?? []
}

/** Moves a brainstorming task to another day, or off the calendar with an empty day. */
export const rescheduleNoteTask = action({
  args: {
    noteId: v.string(),
    entryId: v.string(),
    dueDate: v.string(),
    dueTime: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    await rescheduleNoteTaskFor(ctx, user._id, args)
    return null
  },
})

export async function rescheduleNoteTaskFor(
  ctx: ActionCtx,
  owner: string,
  args: { noteId: string; entryId: string; dueDate: string; dueTime: string },
) {
  try {
    const body = await callNotes(ctx, owner, '/todo/reschedule', args)
    if (!body) throw new ConvexError('Connect Notes first')
  } catch (error) {
    if (error instanceof ConvexError) throw error
    console.error('Unable to move a Notes task', error)
    throw new ConvexError('Notes could not move this task. Try again.')
  }
}

/** Sends Notes a snapshot of the todos due from last month on, for its calendar. */
export const pushCalendar = internalAction({
  args: { owner: v.string(), attempt: v.number() },
  returns: v.null(),
  handler: async (ctx, { owner, attempt }) => {
    // Read at each attempt, so a retry never sends a stale snapshot.
    const takenAt = Date.now()
    const todos = await ctx.runQuery(internal.notes.queries.dueTodosFor, {
      owner,
      from: calendarStart(),
      to: '9999-12-31',
    })
    try {
      await callNotes(ctx, owner, '/todo/calendar-mirror', { todos, takenAt })
    } catch (error) {
      if (attempt + 1 >= MAX_ATTEMPTS) throw error
      await ctx.scheduler.runAfter(retryDelay(attempt), internal.notes.actions.pushCalendar, {
        owner,
        attempt: attempt + 1,
      })
    }
    return null
  },
})

/** Fetches Notes' calendar once, for a calendar that has no snapshot yet. */
export const syncNoteCalendar = action({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await authComponent.getAuthUser(ctx)
    const takenAt = Date.now()
    const body = (await callNotes(ctx, user._id, '/todo/calendar', {
      from: calendarStart(),
      to: '9999-12-31',
    })) as {
      tasks?: Array<Partial<Infer<typeof noteTaskValidator>>>
      listTasks?: Array<Record<string, unknown>>
    } | null
    if (!body?.tasks) return null
    await ctx.runMutation(internal.notes.calendar.storeNoteCalendar, {
      owner: user._id,
      tasks: noteCalendarTasks(body.tasks),
      ...(body.listTasks ? { listTasks: noteListTasks(body.listTasks) } : {}),
      takenAt,
    })
    return null
  },
})

const PRIORITIES: Array<Priority> = ['none', 'low', 'medium', 'high']

/** Notes' tasks field by field, so a Notes deployment older or newer than this one still fits. */
export function noteCalendarTasks(tasks: Array<Record<string, unknown>>) {
  return tasks.slice(0, 500).map((task) => ({
    noteId: String(task.noteId ?? ''),
    noteTitle: String(task.noteTitle ?? ''),
    entryId: String(task.entryId ?? ''),
    title: String(task.title ?? ''),
    dueDate: String(task.dueDate ?? ''),
    dueTime: String(task.dueTime ?? ''),
    priority: PRIORITIES.find((p) => p === task.priority) ?? 'none',
    ...(typeof task.parentEntryId === 'string' && task.parentEntryId
      ? {
          parentEntryId: task.parentEntryId,
          parentTitle: String(task.parentTitle ?? ''),
        }
      : {}),
  }))
}

/** Notes' list tasks field by field, for the same reason. */
export function noteListTasks(tasks: Array<Record<string, unknown>>) {
  return tasks.slice(0, 500).map((task) => ({
    noteId: String(task.noteId ?? ''),
    noteTitle: String(task.noteTitle ?? ''),
    listId: String(task.listId ?? ''),
    entryId: String(task.entryId ?? ''),
    title: String(task.title ?? ''),
    dueDate: String(task.dueDate ?? ''),
    dueTime: String(task.dueTime ?? ''),
    priority: PRIORITIES.find((p) => p === task.priority) ?? 'none',
    completed: task.completed === true,
    subtasks: typeof task.subtasks === 'number' ? task.subtasks : 0,
  }))
}

/** One brainstorming task as it stands in its note, read from Notes now. */
async function findNoteTask(
  ctx: ActionCtx,
  owner: string,
  noteId: string,
  entryId: string,
) {
  let notes: Array<NoteTasks> = []
  try {
    const body = (await callNotes(ctx, owner, '/todo/tasks', {})) as {
      notes?: Array<NoteTasks>
    } | null
    if (!body) throw new ConvexError('Connect Notes first')
    notes = body.notes ?? []
  } catch (error) {
    if (error instanceof ConvexError) throw error
    console.error('Unable to read tasks from Notes', error)
    throw new ConvexError('Notes could not be reached. Try again.')
  }
  const note = notes.find((n) => n.noteId === noteId)
  return { note, task: note?.tasks.find((t) => t.entryId === entryId) }
}

/**
 * A brainstorming task with its description, subtasks and reminders, for its
 * preview page; null once it has left Notes' open tasks.
 */
export const noteTask = action({
  args: { noteId: v.string(), entryId: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      noteTitle: v.string(),
      link: noteTasksValidator.fields.link,
      task: taskEntryValidator,
    }),
  ),
  handler: async (ctx, { noteId, entryId }) => {
    const user = await authComponent.getAuthUser(ctx)
    const { note, task } = await findNoteTask(ctx, user._id, noteId, entryId)
    if (!note || !task) return null
    return {
      noteTitle: note.noteTitle,
      link: note.link,
      task: {
        entryId: task.entryId,
        title: task.title,
        description: task.description,
        dueDate: task.dueDate,
        dueTime: task.dueTime,
        reminders: task.reminders,
        priority: task.priority,
        recurrence: task.recurrence,
        createdAt: task.createdAt,
        subtasks: task.subtasks.map((subtask) => ({
          entryId: subtask.entryId,
          title: subtask.title,
          description: subtask.description,
          dueDate: subtask.dueDate,
          dueTime: subtask.dueTime,
          reminders: subtask.reminders,
          completed: subtask.completed,
          priority: subtask.priority,
        })),
      },
    }
  },
})

/**
 * Sends a brainstorming task to the list its note names, from that list's
 * page, or to the inbox when it names none; then marks it transferred in its note.
 */
export const transferNoteTask = action({
  args: { noteId: v.string(), entryId: v.string(), timeZone: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    await transferNoteTaskFor(ctx, user._id, args)
    return null
  },
})

export async function transferNoteTaskFor(
  ctx: ActionCtx,
  owner: string,
  { noteId, entryId, timeZone }: { noteId: string; entryId: string; timeZone: string },
) {
  // Read now, so the todo gets the task as it is, subtasks and all.
  const { note, task } = await findNoteTask(ctx, owner, noteId, entryId)
  if (!note || !task) throw new ConvexError('That task is no longer open in Notes')
  const items = await ctx.runMutation(internal.notes.mutations.transfer, {
    owner,
    noteId,
    listId: note.link?.listId ?? '',
    timeZone,
    tasks: [task],
  })
  await ctx.scheduler.runAfter(0, internal.notes.actions.pushTransferred, {
    owner,
    noteId,
    items,
    attempt: 0,
  })
}

/** Ticks a brainstorming task off in its note, or reopens it. */
export const completeNoteTask = action({
  args: { noteId: v.string(), entryId: v.string(), completed: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    await completeNoteTaskFor(ctx, user._id, args)
    return null
  },
})

export async function completeNoteTaskFor(
  ctx: ActionCtx,
  owner: string,
  args: { noteId: string; entryId: string; completed: boolean },
) {
  try {
    const body = await callNotes(ctx, owner, '/todo/completed', args)
    if (!body) throw new ConvexError('Connect Notes first')
  } catch (error) {
    if (error instanceof ConvexError) throw error
    console.error('Unable to complete a Notes task', error)
    throw new ConvexError('Notes could not update this task. Try again.')
  }
}
