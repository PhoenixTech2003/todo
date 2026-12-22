import { v } from 'convex/values'
import { internal } from '../_generated/api'
import { reminderFields } from '../notifications/reminderTimes'
import { scheduleSubTaskReminder } from '../notifications/reminders'
import { bumpHead } from '../sync/model'
import { nextOccurrenceDate, recurrenceValidator } from '../todos/recurrence'
import { scheduleTodo } from '../todos/schedule'
import { priorityValidator } from '../planner/validators'
import { NOTE_ID_PREFIX } from './ids'
import type { Infer } from 'convex/values'
import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx, QueryCtx } from '../_generated/server'

/** Where the Notes app lives: its Convex HTTP API and its web app. */
export const notesApiUrl = () => process.env.NOTES_API_URL
export const notesAppUrl = () => process.env.NOTES_APP_URL

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  )
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}

/** Reminder fields for an insert, which takes no nulls. */
function reminders(list: Array<number>) {
  const fields = reminderFields(list)
  return { reminders: fields.reminders, reminderAt: fields.reminderAt ?? undefined }
}

/** A random secret; only call from actions, where randomness is real. */
export function secret() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

const entryFields = {
  entryId: v.string(),
  title: v.string(),
  description: v.string(),
  dueDate: v.string(),
  dueTime: v.string(),
  reminders: v.array(v.number()),
}
export const subtaskEntryValidator = v.object({
  ...entryFields,
  completed: v.boolean(),
  /** Missing from Notes builds before subtasks had priorities. */
  priority: v.optional(priorityValidator),
})
/** A brainstorming task as Notes sends it. */
export const taskEntryValidator = v.object({
  ...entryFields,
  priority: priorityValidator,
  recurrence: v.optional(recurrenceValidator),
  createdAt: v.optional(v.number()),
  subtasks: v.array(subtaskEntryValidator),
})
export type TaskEntry = Infer<typeof taskEntryValidator>

/** The todo and subtasks a task became, as Notes records them. */
export const transferredValidator = v.object({
  entryId: v.string(),
  todoId: v.string(),
  subtasks: v.array(v.object({ entryId: v.string(), subTaskId: v.string() })),
})
export type Transferred = Infer<typeof transferredValidator>

export async function linkFor(ctx: QueryCtx, owner: string) {
  const link = await ctx.db
    .query('notesLinks')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()
  return link?.connectedAt ? link : null
}

/**
 * Creates the todo and subtasks for a brainstorming task. A task already
 * transferred keeps the todo it became, so a retried transfer adds nothing.
 */
export async function insertNoteTask(
  ctx: MutationCtx,
  owner: string,
  args: {
    noteId: string
    /** Missing for the inbox. */
    listId?: Id<'lists'>
    timeZone: string
    task: TaskEntry
    /** The planned day, for a task the plan picked without a due date. */
    dueDate?: string
  },
): Promise<Transferred> {
  const { task } = args
  const existing = await entryRow(ctx, owner, task.entryId)
  const previous = existing?.todoId ? await ctx.db.get(existing.todoId) : null
  if (previous && !previous.deleted) return mapping(ctx, owner, task, previous)

  const now = Date.now()
  // Client IDs are unique per owner, and a deleted todo keeps its own.
  const local = (entryId: string) =>
    `${NOTE_ID_PREFIX}${entryId}${previous ? `:${now}` : ''}`
  const clientId = local(task.entryId)
  const dueDate = task.dueDate || args.dueDate
  const todoId = await ctx.db.insert('todos', {
    createdBy: owner,
    clientId,
    localCreatedAt: now,
    updatedAt: now,
    deleted: false,
    listId: args.listId,
    title: task.title.trim().slice(0, 1000),
    description: task.description || undefined,
    status: 'pending',
    priority: task.priority,
    dueDate,
    dueTime: dueDate ? task.dueTime || undefined : undefined,
    recurrence: dueDate ? task.recurrence : undefined,
    recurrenceIndex: dueDate && task.recurrence ? 0 : undefined,
    timeZone: args.timeZone,
    ...reminders(task.reminders),
  })
  if (existing) await ctx.db.patch(existing._id, { todoId, seriesRoot: clientId })
  else
    await ctx.db.insert('noteEntries', {
      createdBy: owner,
      noteId: args.noteId,
      entryId: task.entryId,
      todoId,
      seriesRoot: clientId,
    })
  await scheduleTodo(ctx, todoId)

  for (const subtask of task.subtasks) {
    if (!subtask.title.trim()) continue
    const subTaskId = await ctx.db.insert('subTasks', {
      createdBy: owner,
      clientId: local(subtask.entryId),
      localCreatedAt: now,
      updatedAt: now,
      deleted: false,
      todoId,
      title: subtask.title.trim().slice(0, 1000),
      description: subtask.description || undefined,
      dueDate: subtask.dueDate || undefined,
      dueTime: subtask.dueDate ? subtask.dueTime || undefined : undefined,
      completed: subtask.completed,
      priority: subtask.priority ?? 'none',
      ...reminders(subtask.reminders),
    })
    const row = await entryRow(ctx, owner, subtask.entryId)
    if (row) await ctx.db.patch(row._id, { subTaskId, todoId: undefined })
    else
      await ctx.db.insert('noteEntries', {
        createdBy: owner,
        noteId: args.noteId,
        entryId: subtask.entryId,
        subTaskId,
      })
    const saved = await ctx.db.get(subTaskId)
    if (saved) await scheduleSubTaskReminder(ctx, saved)
  }
  await bumpHead(ctx, owner)
  return mapping(ctx, owner, task, (await ctx.db.get(todoId))!)
}

export async function entryRow(ctx: QueryCtx, owner: string, entryId: string) {
  return ctx.db
    .query('noteEntries')
    .withIndex('by_createdBy_and_entryId', (q) =>
      q.eq('createdBy', owner).eq('entryId', entryId),
    )
    .unique()
}

async function mapping(
  ctx: QueryCtx,
  owner: string,
  task: TaskEntry,
  todo: Doc<'todos'>,
): Promise<Transferred> {
  const subtasks = []
  for (const subtask of task.subtasks) {
    const row = await entryRow(ctx, owner, subtask.entryId)
    const saved = row?.subTaskId ? await ctx.db.get(row.subTaskId) : null
    if (saved)
      subtasks.push({
        entryId: subtask.entryId,
        subTaskId: saved.clientId ?? saved._id,
      })
  }
  return { entryId: task.entryId, todoId: todo.clientId ?? todo._id, subtasks }
}

/**
 * Tells Notes when a todo that came from it is completed or reopened. A
 * recurring todo counts as complete only once its series has run out.
 */
export async function queueTodoCompletion(
  ctx: MutationCtx,
  todoId: Id<'todos'>,
  before: Doc<'todos'>['status'] | undefined,
) {
  const todo = await ctx.db.get(todoId)
  if (!todo || (before === 'completed') === (todo.status === 'completed'))
    return
  const entry =
    (await ctx.db
      .query('noteEntries')
      .withIndex('by_todoId', (q) => q.eq('todoId', todo._id))
      .first()) ??
    (todo.seriesId
      ? await ctx.db
          .query('noteEntries')
          .withIndex('by_createdBy_and_seriesRoot', (q) =>
            q.eq('createdBy', todo.createdBy).eq('seriesRoot', todo.seriesId),
          )
          .first()
      : null)
  if (!entry) return
  const continues =
    !!todo.recurrence &&
    !!todo.dueDate &&
    nextOccurrenceDate(todo.recurrence, todo.dueDate, todo.recurrenceIndex ?? 0) !==
      null
  if (todo.status === 'completed' && continues) return
  await queueCompletion(ctx, todo.createdBy, entry, todo.status === 'completed')
}

export async function queueSubTaskCompletion(
  ctx: MutationCtx,
  subTask: Doc<'subTasks'>,
  before: boolean | undefined,
) {
  if (before === subTask.completed) return
  const entry = await ctx.db
    .query('noteEntries')
    .withIndex('by_subTaskId', (q) => q.eq('subTaskId', subTask._id))
    .first()
  if (entry)
    await queueCompletion(ctx, subTask.createdBy, entry, subTask.completed)
}

async function queueCompletion(
  ctx: MutationCtx,
  owner: string,
  entry: Doc<'noteEntries'>,
  completed: boolean,
) {
  if (!(await linkFor(ctx, owner))) return
  await ctx.scheduler.runAfter(0, internal.notes.actions.pushCompletion, {
    owner,
    noteId: entry.noteId,
    entryId: entry.entryId,
    completed,
    attempt: 0,
  })
}
