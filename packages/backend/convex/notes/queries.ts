import { v } from 'convex/values'
import { internalQuery, query } from '../_generated/server'
import { authComponent } from '../auth'
import { allLive } from '../planner/model'
import { deletedAncestor, parentOf } from '../sync/model'
import { priorityValidator } from '../planner/validators'
import { isSilenced } from '../todos/silence'
import { linkFor } from './model'
import type { Doc } from '../_generated/dataModel'
import type { ParentRows } from '../sync/model'

/** The most todos, and the most subtasks, one snapshot carries. */
const MAX_DUE = 500

/** Whether this account is connected to Notes, for the plan and connect pages. */
export const connection = query({
  args: {},
  returns: v.union(v.null(), v.object({ connectedAt: v.number() })),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    const link = user ? await linkFor(ctx, user._id) : null
    return link?.connectedAt ? { connectedAt: link.connectedAt } : null
  },
})

export const ownerForToken = internalQuery({
  args: { tokenHash: v.string() },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { tokenHash }) => {
    const link = await ctx.db
      .query('notesLinks')
      .withIndex('by_tokenHash', (q) => q.eq('tokenHash', tokenHash))
      .unique()
    return link?.connectedAt ? link.createdBy : null
  },
})

export const notesToken = internalQuery({
  args: { owner: v.string() },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { owner }) =>
    (await linkFor(ctx, owner))?.notesToken ?? null,
})

/** Workspaces and their lists, for choosing where a note's tasks go. */
export const listsFor = internalQuery({
  args: { owner: v.string() },
  returns: v.array(
    v.object({
      id: v.string(),
      title: v.string(),
      lists: v.array(v.object({ id: v.string(), title: v.string() })),
    }),
  ),
  handler: async (ctx, { owner }) => {
    const workspaces = await allLive(ctx, 'workspace', owner)
    const lists = await allLive(ctx, 'lists', owner)
    return workspaces
      .map((workspace) => ({
        id: workspace.clientId ?? workspace._id,
        title: workspace.title,
        lists: lists
          .filter((list) => list.workspaceId === workspace._id)
          .map((list) => ({
            id: list.clientId ?? list._id,
            title: list.title,
          })),
      }))
      .sort((a, b) => a.title.localeCompare(b.title))
  },
})

/** Open todos due from one day to another, for Notes' due-date calendar. */
export const dueTodosFor = internalQuery({
  args: { owner: v.string(), from: v.string(), to: v.string() },
  returns: v.array(
    v.object({
      id: v.string(),
      title: v.string(),
      dueDate: v.string(),
      dueTime: v.string(),
      priority: priorityValidator,
      workspaceTitle: v.string(),
      listTitle: v.string(),
      recurring: v.boolean(),
      /** Set on a subtask: the todo it belongs to. */
      parentId: v.optional(v.string()),
      parentTitle: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, { owner, from, to }) => {
    // Finished todos far outnumber open ones, so only open ones are read.
    const open = await Promise.all(
      (['pending', 'overdue'] as const).map((status) =>
        ctx.db
          .query('todos')
          .withIndex('by_createdBy_status_dueDate', (q) =>
            q
              .eq('createdBy', owner)
              .eq('status', status)
              .gte('dueDate', from)
              .lte('dueDate', to),
          )
          .take(MAX_DUE),
      ),
    )
    const todos = open
      .flat()
      .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
      .slice(0, MAX_DUE)
    const rows: ParentRows = new Map()
    /** The todo's list and that list's workspace, by title. */
    const placeOf = async (todo: Doc<'todos'>) => {
      const list = (await parentOf(ctx, 'todos', todo, rows)) as Doc<'lists'> | null
      const workspace = list
        ? ((await parentOf(ctx, 'lists', list, rows)) as Doc<'workspace'> | null)
        : null
      return {
        workspaceTitle: workspace?.title ?? '',
        listTitle: list?.title ?? '',
      }
    }
    const result = []
    for (const todo of todos) {
      if (!todo.dueDate || (await deletedAncestor(ctx, 'todos', todo, rows)))
        continue
      result.push({
        id: todo.clientId ?? todo._id,
        title: todo.title,
        dueDate: todo.dueDate,
        dueTime: todo.dueTime ?? '',
        priority: todo.priority,
        ...(await placeOf(todo)),
        recurring: !!todo.recurrence,
      })
    }
    // Subtasks with a day of their own, under their open todo's place.
    const subTasks = await ctx.db
      .query('subTasks')
      .withIndex('by_createdBy_dueDate', (q) =>
        q.eq('createdBy', owner).gte('dueDate', from).lte('dueDate', to),
      )
      .take(MAX_DUE)
    for (const subTask of subTasks) {
      if (!subTask.dueDate || subTask.completed || subTask.deleted) continue
      const todo = (await parentOf(ctx, 'subTasks', subTask, rows)) as Doc<'todos'> | null
      if (
        !todo ||
        todo.status === 'completed' ||
        isSilenced(todo) ||
        (await deletedAncestor(ctx, 'todos', todo, rows))
      )
        continue
      result.push({
        id: subTask.clientId ?? subTask._id,
        title: subTask.title,
        dueDate: subTask.dueDate,
        dueTime: subTask.dueTime ?? '',
        priority: subTask.priority ?? 'none',
        ...(await placeOf(todo)),
        recurring: false,
        parentId: todo.clientId ?? todo._id,
        parentTitle: todo.title,
      })
    }
    return result
  },
})
