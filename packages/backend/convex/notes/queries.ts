import { v } from 'convex/values'
import { internalQuery, query } from '../_generated/server'
import { authComponent } from '../auth'
import { allLive } from '../planner/model'
import { deletedAncestor } from '../sync/model'
import { priorityValidator } from '../planner/validators'
import { linkFor } from './model'
import type { Id } from '../_generated/dataModel'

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
    const todos = await ctx.db
      .query('todos')
      .withIndex('by_createdBy_dueDate', (q) =>
        q.eq('createdBy', owner).gte('dueDate', from).lte('dueDate', to),
      )
      .take(500)
    // Each list's title and its workspace's, read once however many todos share it.
    const places = new Map<
      Id<'lists'>,
      { listTitle: string; workspaceTitle: string }
    >()
    const result = []
    for (const todo of todos) {
      if (
        !todo.dueDate ||
        todo.status === 'completed' ||
        (await deletedAncestor(ctx, 'todos', todo))
      )
        continue
      if (todo.listId && !places.has(todo.listId)) {
        const list = await ctx.db.get(todo.listId)
        const workspace = list ? await ctx.db.get(list.workspaceId) : null
        places.set(todo.listId, {
          listTitle: list?.title ?? '',
          workspaceTitle: workspace?.title ?? '',
        })
      }
      const place = todo.listId ? places.get(todo.listId) : undefined
      result.push({
        id: todo.clientId ?? todo._id,
        title: todo.title,
        dueDate: todo.dueDate,
        dueTime: todo.dueTime ?? '',
        priority: todo.priority,
        workspaceTitle: place?.workspaceTitle ?? '',
        listTitle: place?.listTitle ?? '',
        recurring: !!todo.recurrence,
      })
    }
    // Subtasks with a day of their own, under their open todo's place.
    const subTasks = await ctx.db
      .query('subTasks')
      .withIndex('by_createdBy_dueDate', (q) =>
        q.eq('createdBy', owner).gte('dueDate', from).lte('dueDate', to),
      )
      .take(500)
    for (const subTask of subTasks) {
      if (!subTask.dueDate || subTask.completed || subTask.deleted) continue
      const todo = await ctx.db.get(subTask.todoId)
      if (
        !todo ||
        todo.status === 'completed' ||
        (await deletedAncestor(ctx, 'todos', todo))
      )
        continue
      if (todo.listId && !places.has(todo.listId)) {
        const list = await ctx.db.get(todo.listId)
        const workspace = list ? await ctx.db.get(list.workspaceId) : null
        places.set(todo.listId, {
          listTitle: list?.title ?? '',
          workspaceTitle: workspace?.title ?? '',
        })
      }
      const place = todo.listId ? places.get(todo.listId) : undefined
      result.push({
        id: subTask.clientId ?? subTask._id,
        title: subTask.title,
        dueDate: subTask.dueDate,
        dueTime: subTask.dueTime ?? '',
        priority: subTask.priority ?? 'none',
        workspaceTitle: place?.workspaceTitle ?? '',
        listTitle: place?.listTitle ?? '',
        recurring: false,
        parentId: todo.clientId ?? todo._id,
        parentTitle: todo.title,
      })
    }
    return result
  },
})
