import { ConvexError, v } from 'convex/values'
import { internalMutation } from '../_generated/server'
import {
  discardFor,
  saveSettingsFor,
  updateSlotsFor,
} from '../planner/mutations'
import { writeRecord } from '../sync/mutations'
import { find } from '../sync/model'
import { recurrenceValidator } from '../todos/recurrence'
import { silenceLengthValidator } from '../todos/silence'
import { timeZoneOf } from '../wrapped/model'
import { act, dueOf, dueText, instantsOf, taskEdit } from './model'
import type { Doc } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'

/**
 * The writes MCP agents make, each as the app's own action. The owner comes
 * from the verified connection; every other ID is checked by the action.
 */

const owner = v.string()
const title = v.string()
const priority = v.union(
  v.literal('high'),
  v.literal('medium'),
  v.literal('low'),
  v.literal('none'),
)
const category = v.union(
  v.literal('health'),
  v.literal('fitness'),
  v.literal('learning'),
  v.literal('mindfulness'),
  v.literal('productivity'),
  v.literal('social'),
  v.literal('creative'),
  v.literal('other'),
)

const reminders = async (
  ctx: MutationCtx,
  owner: string,
  times: Array<string> | undefined,
) => times && instantsOf(times, await timeZoneOf(ctx, owner))

/** The plain-text description, until the app's rich editor takes it over. */
async function describe(
  ctx: MutationCtx,
  owner: string,
  todoId: string,
  description: string | null,
) {
  const row = (await find(ctx, 'todos', owner, todoId)) as Doc<'todos'> | null
  if (!row) throw new ConvexError('No task with that ID')
  if (row.descriptionVersion)
    throw new ConvexError(
      'This description has been edited in the app, so it can only be changed there',
    )
  await writeRecord(ctx, owner, {
    id: todoId,
    kind: 'todos',
    writeId: `mcp:${crypto.randomUUID()}`,
    createdAt: Date.now(),
    fields: { description: description?.trim() || null },
  })
}

export const createWorkspace = internalMutation({
  args: { owner, title },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'createWorkspace', input),
})

export const renameWorkspace = internalMutation({
  args: { owner, workspaceId: v.string(), title },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'updateWorkspaceDetails', input),
})

export const deleteWorkspace = internalMutation({
  args: { owner, workspaceId: v.string() },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'deleteWorkspace', input),
})

export const createList = internalMutation({
  args: { owner, workspaceId: v.string(), title },
  handler: (ctx, { owner, ...input }) => act(ctx, owner, 'createList', input),
})

export const renameList = internalMutation({
  args: { owner, listId: v.string(), title },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'updatelistDetails', input),
})

export const deleteList = internalMutation({
  args: { owner, listId: v.string() },
  handler: (ctx, { owner, ...input }) => act(ctx, owner, 'deleteList', input),
})

export const createTodo = internalMutation({
  args: {
    owner,
    title,
    listId: v.optional(v.string()),
    due: v.optional(v.string()),
    priority: v.optional(priority),
    recurrence: v.optional(recurrenceValidator),
    reminders: v.optional(v.array(v.string())),
    description: v.optional(v.string()),
  },
  handler: async (ctx, { owner, due, description, ...input }) => {
    const changed = await act(ctx, owner, 'createTodo', {
      ...input,
      dueDate: dueOf(due),
      reminders: await reminders(ctx, owner, input.reminders),
    })
    if (description) await describe(ctx, owner, changed[0].id, description)
    return changed
  },
})

/**
 * Changes only what is sent; `due` and `recurrence` null take them off, and
 * `listId` null moves the task to the inbox. Editing reopens a done task, as
 * the app's edit form does.
 */
export const updateTodo = internalMutation({
  args: {
    owner,
    todoId: v.string(),
    title: v.optional(title),
    due: v.optional(v.union(v.string(), v.null())),
    priority: v.optional(priority),
    recurrence: v.optional(v.union(recurrenceValidator, v.null())),
    listId: v.optional(v.union(v.string(), v.null())),
    reminders: v.optional(v.array(v.string())),
    description: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, { owner, todoId, listId, description, ...edit }) => {
    const { item: todo, apply } = await taskEdit(
      ctx,
      owner,
      'todos',
      todoId,
      listId,
    )
    const changed = []
    const times = await reminders(ctx, owner, edit.reminders)
    if (
      edit.title !== undefined ||
      edit.due !== undefined ||
      edit.priority ||
      edit.recurrence !== undefined
    )
      changed.push(
        ...(await apply('updateTodo', {
          todoId,
          title: edit.title ?? todo.title ?? '',
          dueDate:
            edit.due === undefined
              ? (dueText(todo) ?? undefined)
              : dueOf(edit.due),
          priority: edit.priority ?? todo.priority,
          recurrence:
            edit.recurrence === undefined ? todo.recurrence : edit.recurrence,
          reminders: times,
        })),
      )
    else if (times)
      changed.push(
        ...(await apply('setTodoReminders', {
          todoId,
          reminders: times,
        })),
      )
    if (listId !== undefined)
      changed.push(
        ...(await apply('moveTodoToList', {
          todoId,
          listId: listId ?? undefined,
        })),
      )
    if (description !== undefined)
      await describe(ctx, owner, todoId, description)
    return changed
  },
})

export const setTodoStatus = internalMutation({
  args: {
    owner,
    todoId: v.string(),
    status: v.union(
      v.literal('pending'),
      v.literal('completed'),
      v.literal('overdue'),
    ),
  },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'toggleTodoStatus', input),
})

export const moveTodoToDate = internalMutation({
  args: { owner, todoId: v.string(), dueDate: v.string() },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'moveTodoToDate', input),
})

export const skipTodoOccurrence = internalMutation({
  args: { owner, todoId: v.string() },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'skipTodoOccurrence', input),
})

export const catchUpTodo = internalMutation({
  args: { owner, todoId: v.string() },
  handler: (ctx, { owner, ...input }) => act(ctx, owner, 'catchUpTodo', input),
})

export const silenceTodo = internalMutation({
  args: { owner, todoId: v.string(), length: silenceLengthValidator },
  handler: (ctx, { owner, ...input }) => act(ctx, owner, 'silenceTodo', input),
})

export const resumeTodo = internalMutation({
  args: { owner, todoId: v.string() },
  handler: (ctx, { owner, ...input }) => act(ctx, owner, 'resumeTodo', input),
})

export const deleteTodo = internalMutation({
  args: { owner, todoId: v.string() },
  handler: (ctx, { owner, ...input }) => act(ctx, owner, 'deleteTodo', input),
})

export const addSubTask = internalMutation({
  args: {
    owner,
    todoId: v.string(),
    title,
    description: v.optional(v.string()),
    due: v.optional(v.string()),
    priority: v.optional(priority),
    reminders: v.optional(v.array(v.string())),
  },
  handler: async (ctx, { owner, due, ...input }) =>
    act(ctx, owner, 'addSubTask', {
      ...input,
      dueDate: dueOf(due),
      reminders: await reminders(ctx, owner, input.reminders),
    }),
})

export const updateSubTask = internalMutation({
  args: {
    owner,
    subTaskId: v.string(),
    title: v.optional(title),
    description: v.optional(v.union(v.string(), v.null())),
    due: v.optional(v.union(v.string(), v.null())),
    priority: v.optional(priority),
    reminders: v.optional(v.array(v.string())),
  },
  handler: async (ctx, { owner, subTaskId, ...edit }) => {
    const { item: subTask, apply } = await taskEdit(
      ctx,
      owner,
      'subTasks',
      subTaskId,
    )
    const times = await reminders(ctx, owner, edit.reminders)
    if (
      times &&
      edit.title === undefined &&
      edit.description === undefined &&
      edit.due === undefined &&
      edit.priority === undefined
    )
      return apply('setSubTaskReminders', {
        subTaskId,
        reminders: times,
      })
    return apply('updateSubTask', {
      subTaskId,
      title: edit.title ?? subTask.title ?? '',
      description:
        (edit.description === undefined
          ? subTask.description
          : edit.description) ?? undefined,
      dueDate:
        edit.due === undefined
          ? (dueText(subTask) ?? undefined)
          : dueOf(edit.due),
      priority: edit.priority,
      reminders: times,
    })
  },
})

export const setSubTaskCompleted = internalMutation({
  args: { owner, subTaskId: v.string(), completed: v.boolean() },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'toggleSubTask', input),
})

export const deleteSubTask = internalMutation({
  args: { owner, subTaskId: v.string() },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'deleteSubTask', input),
})

export const createHabit = internalMutation({
  args: {
    owner,
    title,
    description: v.optional(v.string()),
    frequency: v.union(v.literal('daily'), v.literal('weekly')),
    category,
    goal: v.optional(v.union(v.literal('build'), v.literal('break'))),
  },
  handler: (ctx, { owner, ...input }) => act(ctx, owner, 'createHabit', input),
})

export const logHabit = internalMutation({
  args: {
    owner,
    habitId: v.string(),
    date: v.string(),
    completed: v.boolean(),
    reason: v.optional(v.union(v.string(), v.null())),
  },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'toggleHabitCompletion', input),
})

export const setHabitReminder = internalMutation({
  args: {
    owner,
    habitId: v.string(),
    reminderTime: v.union(v.string(), v.null()),
    reminderDays: v.optional(v.array(v.number())),
  },
  handler: (ctx, { owner, reminderDays, ...input }) =>
    act(ctx, owner, 'setHabitReminder', {
      ...input,
      reminderDays: reminderDays?.length ? reminderDays : null,
    }),
})

export const setHabitFocus = internalMutation({
  args: { owner, habitId: v.string(), focus: v.boolean() },
  handler: (ctx, { owner, ...input }) =>
    act(ctx, owner, 'setHabitFocus', input),
})

export const deleteHabit = internalMutation({
  args: { owner, habitId: v.string() },
  handler: (ctx, { owner, ...input }) => act(ctx, owner, 'deleteHabit', input),
})

const slots = {
  deep: v.array(v.string()),
  important: v.array(v.string()),
  rest: v.array(v.string()),
}

export const updatePlanSlots = internalMutation({
  args: { owner, planId: v.id('plans'), ...slots },
  handler: (ctx, { owner, planId, ...input }) =>
    updateSlotsFor(ctx, owner, planId, input),
})

export const discardPlan = internalMutation({
  args: { owner, planId: v.id('plans') },
  handler: (ctx, { owner, planId }) => discardFor(ctx, owner, planId),
})

export const setPlanTime = internalMutation({
  args: { owner, time: v.string() },
  handler: async (ctx, { owner, time }) =>
    saveSettingsFor(ctx, owner, {
      time,
      timeZone: await timeZoneOf(ctx, owner),
    }),
})
