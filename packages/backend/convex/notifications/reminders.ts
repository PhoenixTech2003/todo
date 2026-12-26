import { v } from 'convex/values'
import { internalMutation } from '../_generated/server'
import { internal } from '../_generated/api'
import { deletedAncestor } from '../sync/model'
import { isSilenced } from '../todos/silence'
import {
  describeDue,
  habitUnitDates,
  nextHabitReminder,
  remindersOf,
} from './reminderTimes'
import type { MutationCtx } from '../_generated/server'
import type { Doc, Id } from '../_generated/dataModel'

async function cancel(
  ctx: MutationCtx,
  job: Id<'_scheduled_functions'> | undefined,
) {
  if (!job) return
  const state = await ctx.db.system.get(job)
  if (state?.state.kind === 'pending') await ctx.scheduler.cancel(job)
}

/** Cancels an entry's pending reminders, including a legacy single one. */
async function cancelAll(
  ctx: MutationCtx,
  entry: Doc<'todos'> | Doc<'subTasks'>,
) {
  for (const job of [
    ...(entry.reminderScheduledFunctionIds ?? []),
    entry.reminderScheduledFunctionId,
  ])
    await cancel(ctx, job)
}

/** Replaces a todo's pending reminders with ones for its current state. */
export async function scheduleTodoReminder(
  ctx: MutationCtx,
  todo: Doc<'todos'>,
) {
  await cancelAll(ctx, todo)
  const jobs: Array<Id<'_scheduled_functions'>> = []
  if (
    todo.status !== 'completed' &&
    !(await deletedAncestor(ctx, 'todos', todo))
  )
    for (const at of remindersOf(todo))
      if (at > Date.now())
        jobs.push(
          await ctx.scheduler.runAt(
            at,
            internal.notifications.reminders.fireTodo,
            { todoId: todo._id, at },
          ),
        )
  await ctx.db.patch(todo._id, {
    reminderScheduledFunctionIds: jobs,
    reminderScheduledFunctionId: undefined,
  })
}

/** Replaces a subtask's pending reminders with ones for its current state. */
export async function scheduleSubTaskReminder(
  ctx: MutationCtx,
  subTask: Doc<'subTasks'>,
) {
  await cancelAll(ctx, subTask)
  const jobs: Array<Id<'_scheduled_functions'>> = []
  if (!subTask.completed && !(await deletedAncestor(ctx, 'subTasks', subTask)))
    for (const at of remindersOf(subTask))
      if (at > Date.now())
        jobs.push(
          await ctx.scheduler.runAt(
            at,
            internal.notifications.reminders.fireSubTask,
            { subTaskId: subTask._id, at },
          ),
        )
  await ctx.db.patch(subTask._id, {
    reminderScheduledFunctionIds: jobs,
    reminderScheduledFunctionId: undefined,
  })
}

/** Replaces a habit's pending reminder with the next one its settings call for. */
export async function scheduleHabitReminder(
  ctx: MutationCtx,
  habit: Doc<'habits'>,
) {
  await cancel(ctx, habit.reminderScheduledFunctionId)
  const at = habit.deleted ? null : nextHabitReminder(habit)
  const job = at
    ? await ctx.scheduler.runAt(
        at,
        internal.notifications.reminders.fireHabit,
        {
          habitId: habit._id,
          at,
        },
      )
    : undefined
  await ctx.db.patch(habit._id, {
    nextReminderAt: at ?? undefined,
    reminderScheduledFunctionId: job,
  })
}

export const fireTodo = internalMutation({
  args: { todoId: v.id('todos'), at: v.number() },
  handler: async (ctx, { todoId, at }) => {
    const todo = await ctx.db.get(todoId)
    // A reminder moved or cleared since this run was scheduled.
    if (!todo || !remindersOf(todo).includes(at)) return
    if (
      todo.status === 'completed' ||
      isSilenced(todo) ||
      (await deletedAncestor(ctx, 'todos', todo))
    )
      return
    await ctx.scheduler.runAfter(0, internal.notifications.push.send, {
      owner: todo.createdBy,
      title: todo.status === 'overdue' ? 'Overdue' : 'Reminder',
      body: todo.dueDate
        ? `${todo.title} · due ${describeDue(todo.dueDate, todo.dueTime, todo.timeZone)}`
        : todo.title,
      categoryId: 'todo',
      data: { todoId: todo.clientId ?? todoId },
    })
  },
})

export const fireSubTask = internalMutation({
  args: { subTaskId: v.id('subTasks'), at: v.number() },
  handler: async (ctx, { subTaskId, at }) => {
    const subTask = await ctx.db.get(subTaskId)
    if (!subTask || !remindersOf(subTask).includes(at)) return
    if (subTask.completed || (await deletedAncestor(ctx, 'subTasks', subTask)))
      return
    const parent = await ctx.db.get(subTask.todoId)
    if (parent && isSilenced(parent)) return
    await ctx.scheduler.runAfter(0, internal.notifications.push.send, {
      owner: subTask.createdBy,
      title: parent ? `Reminder · ${parent.title}` : 'Reminder',
      body: subTask.dueDate
        ? `${subTask.title} · due ${describeDue(subTask.dueDate, subTask.dueTime, parent?.timeZone)}`
        : subTask.title,
      categoryId: 'subtask',
      data: {
        subTaskId: subTask.clientId ?? subTaskId,
        todoId: parent?.clientId ?? subTask.todoId,
      },
    })
  },
})

export const fireHabit = internalMutation({
  args: { habitId: v.id('habits'), at: v.number() },
  handler: async (ctx, { habitId, at }) => {
    const habit = await ctx.db.get(habitId)
    if (!habit || habit.deleted || habit.nextReminderAt !== at) return
    const dates = habitUnitDates(habit.frequency, habit.timeZone)
    const marks = await ctx.db
      .query('habitCompletions')
      .withIndex('by_habitId', (q) => q.eq('habitId', habitId))
      .filter((q) => q.neq(q.field('deleted'), true))
      .collect()
    const done = marks.some((mark) => dates.includes(mark.completedDate))
    const breaking = habit.goal === 'break'
    // A habit to break is checked in on by staying quiet; a slip already
    // logged today needs no nudge either.
    if (!done)
      await ctx.scheduler.runAfter(0, internal.notifications.push.send, {
        owner: habit.createdBy,
        title: habit.title,
        body: breaking
          ? 'Still clean today? Log it if you slipped.'
          : habit.frequency === 'weekly'
            ? 'Not marked this week yet.'
            : 'Time to mark it for today.',
        categoryId: breaking ? 'slip' : 'habit',
        data: {
          habitId: habit.clientId ?? habitId,
          ...(breaking && { breaking: 'true' }),
        },
      })
    await scheduleHabitReminder(ctx, habit)
  },
})
