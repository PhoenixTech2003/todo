import { ConvexError, v } from 'convex/values'
import { fromZonedTime } from 'date-fns-tz'
import { internalMutation } from '../_generated/server'
import { reminderFields, remindersOf } from '../notifications/reminderTimes'
import { bumpHead, deletedAncestor, find } from '../sync/model'
import { isPastDue } from '../todos/due'
import { todoMarks } from '../todos/marks'
import { scheduleTodo } from '../todos/schedule'
import { insertNoteTask, taskEntryValidator, transferredValidator } from './model'
import { queueCalendarPush } from './calendar'
import { act } from '../agent/model'
import type { Doc, Id } from '../_generated/dataModel'

const CODE_LIFETIME = 10 * 60_000

/** Records an approved connection until Notes redeems its code. */
export const storeConnect = internalMutation({
  args: { owner: v.string(), state: v.string(), codeHash: v.string() },
  returns: v.null(),
  handler: async (ctx, { owner, state, codeHash }) => {
    const link = await ctx.db
      .query('notesLinks')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    const fields = {
      state,
      codeHash,
      codeExpiresAt: Date.now() + CODE_LIFETIME,
    }
    // A new connection replaces the old one; its tokens stop working.
    if (link)
      await ctx.db.replace(link._id, { createdBy: owner, ...fields })
    else await ctx.db.insert('notesLinks', { createdBy: owner, ...fields })
    return null
  },
})

/** Trades a one-time code for the connection's tokens. */
export const redeemCode = internalMutation({
  args: {
    codeHash: v.string(),
    state: v.string(),
    tokenHash: v.string(),
    notesToken: v.string(),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const link = await ctx.db
      .query('notesLinks')
      .withIndex('by_codeHash', (q) => q.eq('codeHash', args.codeHash))
      .unique()
    if (
      !link ||
      link.state !== args.state ||
      (link.codeExpiresAt ?? 0) < Date.now()
    )
      return false
    await ctx.db.patch(link._id, {
      codeHash: undefined,
      codeExpiresAt: undefined,
      tokenHash: args.tokenHash,
      notesToken: args.notesToken,
      connectedAt: Date.now(),
    })
    // Notes' calendar starts out with what is already due here.
    await queueCalendarPush(ctx, link.createdBy)
    return true
  },
})

export const forget = internalMutation({
  args: { owner: v.string() },
  returns: v.null(),
  handler: async (ctx, { owner }) => {
    const link = await ctx.db
      .query('notesLinks')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    if (link) await ctx.db.delete(link._id)
    const calendar = await ctx.db
      .query('noteCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    if (calendar) await ctx.db.delete(calendar._id)
    return null
  },
})

/** Sends a brainstorming note's tasks to one of the owner's lists, or the inbox without one. */
export const transfer = internalMutation({
  args: {
    owner: v.string(),
    noteId: v.string(),
    /** Empty for the inbox. */
    listId: v.string(),
    timeZone: v.string(),
    tasks: v.array(taskEntryValidator),
  },
  returns: v.array(transferredValidator),
  handler: async (ctx, args) => {
    const list = args.listId ? await find(ctx, 'lists', args.owner, args.listId) : null
    if (args.listId && (!list || (await deletedAncestor(ctx, 'lists', list))))
      throw new ConvexError('That To-do list no longer exists')
    const result = []
    for (const task of args.tasks) {
      if (!task.title.trim()) continue
      result.push(
        await insertNoteTask(ctx, args.owner, {
          noteId: args.noteId,
          listId: list?._id as Id<'lists'> | undefined,
          timeZone: args.timeZone,
          task,
        }),
      )
    }
    return result
  },
})

const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^\d{2}:\d{2}$/

/**
 * Moves an open todo to another day from Notes' calendar, or takes it off
 * the calendar. Its reminders move with it.
 */
export const reschedule = internalMutation({
  args: {
    owner: v.string(),
    todoId: v.string(),
    dueDate: v.string(),
    dueTime: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, { owner, todoId, dueDate, dueTime }) => {
    if ((dueDate && !DATE.test(dueDate)) || (dueTime && !TIME.test(dueTime)))
      throw new ConvexError('Send the day as YYYY-MM-DD and the time as HH:mm')
    const todo = (await find(ctx, 'todos', owner, todoId)) as Doc<'todos'> | null
    // A subtask moves by the app's own action; its time and reminders follow.
    if (!todo) {
      const subTask = await find(ctx, 'subTasks', owner, todoId)
      if (!subTask || subTask.deleted)
        throw new ConvexError('That subtask is no longer in To-do')
      await act(ctx, owner, 'moveSubTaskToDate', { subTaskId: todoId, dueDate })
      return null
    }
    if (
      !todo ||
      todo.status === 'completed' ||
      (await deletedAncestor(ctx, 'todos', todo))
    )
      throw new ConvexError('That todo is no longer open in To-do')
    const zone = todo.timeZone ?? 'UTC'
    const at = (date: string, time?: string) =>
      fromZonedTime(`${date}T${time || '00:00'}`, zone).getTime()
    const shift =
      todo.dueDate && dueDate ? at(dueDate, dueTime) - at(todo.dueDate, todo.dueTime) : 0
    const due = {
      dueDate: dueDate || undefined,
      dueTime: (dueDate && dueTime) || undefined,
    }
    const reminders = reminderFields(remindersOf(todo).map((time) => time + shift))
    const status = isPastDue({ ...due, timeZone: todo.timeZone }) ? 'overdue' : 'pending'
    await ctx.db.patch(todo._id, {
      ...due,
      ...todoMarks(todo, { status, dueDate: due.dueDate }),
      // Without a due date there is nothing to repeat from.
      ...(dueDate ? {} : { recurrence: undefined, recurrenceIndex: undefined }),
      silence: undefined,
      status,
      reminders: reminders.reminders,
      reminderAt: reminders.reminderAt ?? undefined,
      updatedAt: Date.now(),
    })
    await scheduleTodo(ctx, todo._id)
    await bumpHead(ctx, owner)
    return null
  },
})

/** Ticks a todo or subtask off from Notes' calendar, or reopens it. */
export const complete = internalMutation({
  args: { owner: v.string(), id: v.string(), completed: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { owner, id, completed }) => {
    const todo = (await find(ctx, 'todos', owner, id)) as Doc<'todos'> | null
    if (todo && !todo.deleted) {
      await act(ctx, owner, 'toggleTodoStatus', {
        todoId: id,
        status: completed
          ? 'completed'
          : isPastDue(todo)
            ? 'overdue'
            : 'pending',
      })
      return null
    }
    const subTask = await find(ctx, 'subTasks', owner, id)
    if (!subTask || subTask.deleted)
      throw new ConvexError('That task is no longer in To-do')
    await act(ctx, owner, 'toggleSubTask', { subTaskId: id, completed })
    return null
  },
})
