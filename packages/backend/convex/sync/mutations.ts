import { ConvexError, v } from 'convex/values'
import { mutation } from '../_generated/server'
import { authComponent } from '../auth'
import {
  scheduleHabitReminder,
  scheduleSubTaskReminder,
} from '../notifications/reminders'
import { queueSubTaskCompletion, queueTodoCompletion } from '../notes/model'
import { capFocus } from '../planner/model'
import { scheduleTodo } from '../todos/schedule'
import { todoMarks } from '../todos/marks'
import {
  reminderFields,
  remindersOf,
  replaceEarliestReminder,
} from '../notifications/reminderTimes'
import { carryDescription } from '../descriptions/model'
import { kindValidator, patchValidator } from './validators'
import {
  bumpHead,
  deletedAncestor,
  find,
  parents,
  receipt,
  record,
  validate,
} from './model'
import type { Doc } from '../_generated/dataModel'

export const write = mutation({
  args: {
    id: v.string(),
    kind: kindValidator,
    writeId: v.string(),
    createdAt: v.number(),
    fields: patchValidator,
  },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    let row = await find(ctx, args.kind, user._id, args.id)
    if (await receipt(ctx, user._id, args.writeId)) {
      if (!row) throw new ConvexError('Record no longer exists')
      return record(ctx, args.kind, row)
    }
    if (row?.deleted && args.kind !== 'habitCompletions')
      return record(ctx, args.kind, row)
    validate(args.kind, args.fields, !row)
    // What completion looked like before this write, to tell Notes of a change.
    const previous = row as Partial<Doc<'todos'> & Doc<'subTasks'>> | null
    const patch: Record<string, unknown> = {
      ...args.fields,
      updatedAt: Date.now(),
      lastWriteId: args.writeId,
    }
    // Once a description has editor history, the plain text is its frozen
    // seed; builds from before the editor must not change it.
    if (
      args.kind === 'todos' &&
      (row as Doc<'todos'> | null)?.descriptionVersion
    )
      delete patch.description
    const relation = parents[args.kind]
    let inheritedDelete = false
    if (relation) {
      const current = row ? await record(ctx, args.kind, row) : null
      const parentId =
        relation[0] in args.fields
          ? (args.fields as Record<string, unknown>)[relation[0]]
          : (current as Record<string, unknown> | null)?.[relation[0]]
      if (parentId) {
        const parent = await find(
          ctx,
          relation[1],
          user._id,
          parentId as string,
        )
        if (!parent) throw new ConvexError('Parent has not synced yet')
        patch[relation[0]] = parent._id
        inheritedDelete = await deletedAncestor(ctx, relation[1], parent)
      }
    }
    if (inheritedDelete) patch.deleted = true
    const { reminders, reminderAt } = args.fields
    if (
      (args.kind === 'todos' || args.kind === 'subTasks') &&
      (reminders !== undefined || reminderAt !== undefined)
    ) {
      const saved = row as Doc<'todos' | 'subTasks'> | null
      Object.assign(
        patch,
        reminderFields(
          reminders !== undefined
            ? (reminders ?? [])
            : replaceEarliestReminder(
                saved ? remindersOf(saved) : [],
                saved?.reminderAt,
                reminderAt,
              ),
        ),
      )
    }
    if (args.kind === 'todos')
      Object.assign(
        patch,
        todoMarks(previous as Doc<'todos'> | null, args.fields),
      )
    if (
      args.kind === 'subTasks' &&
      args.fields.completed !== undefined &&
      args.fields.completed !== previous?.completed
    )
      patch.completedAt = args.fields.completed ? Date.now() : undefined
    for (const field of Object.keys(patch))
      if (patch[field] === null) patch[field] = undefined
    if (!row) {
      if (args.id.length > 300 || args.id.length < 8)
        throw new ConvexError('Invalid local ID')
      // A completion has one stable identity per habit and calendar date.
      if (args.kind === 'habitCompletions') {
        const existing = await ctx.db
          .query('habitCompletions')
          .withIndex('by_habitId_date', (q) =>
            q
              .eq('habitId', patch.habitId as never)
              .eq('completedDate', patch.completedDate as string),
          )
          .unique()
        if (existing) row = existing
      }
    }
    const creating = !row
    if (row) {
      await ctx.db.patch(row._id, patch)
    } else {
      const id = await ctx.db.insert(args.kind, {
        ...patch,
        createdBy: user._id,
        clientId: args.id,
        localCreatedAt: args.createdAt,
        deleted: patch.deleted ?? false,
        ...(args.kind === 'habits'
          ? { currentStreak: 0, longestStreak: 0, totalCompletions: 0 }
          : {}),
      } as never)
      row = await ctx.db.get(id)
    }
    if (!row) throw new ConvexError('Unable to save record')
    if (args.kind === 'todos') {
      const todoId = ctx.db.normalizeId('todos', row._id)!
      await scheduleTodo(ctx, todoId)
      if (creating) await carryDescription(ctx, user._id, row as Doc<'todos'>)
      if (args.fields.status !== undefined)
        await queueTodoCompletion(ctx, todoId, previous?.status)
    }
    if (args.kind === 'subTasks') {
      const subTask = await ctx.db.get(ctx.db.normalizeId('subTasks', row._id)!)
      if (subTask) await scheduleSubTaskReminder(ctx, subTask)
      if (subTask && args.fields.completed !== undefined)
        await queueSubTaskCompletion(ctx, subTask, previous?.completed)
    }
    if (args.kind === 'habits' && args.fields.focus) {
      const habit = await ctx.db.get(ctx.db.normalizeId('habits', row._id)!)
      if (habit) await capFocus(ctx, habit)
    }
    if (args.kind === 'habits') {
      const habit = await ctx.db.get(ctx.db.normalizeId('habits', row._id)!)
      if (habit) await scheduleHabitReminder(ctx, habit)
    }
    await bumpHead(ctx, user._id)
    await ctx.db.insert('syncReceipts', {
      createdBy: user._id,
      writeId: args.writeId,
    })
    return record(ctx, args.kind, (await ctx.db.get(row._id))!)
  },
})
