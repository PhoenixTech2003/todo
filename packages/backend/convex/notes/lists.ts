import { v } from 'convex/values'
import { query } from '../_generated/server'
import { authComponent } from '../auth'
import { entryRow } from './model'
import { noteListTaskValidator } from './validators'

/**
 * Brainstorming tasks show on the page of the list their note sends to,
 * live from Notes' snapshot, until they are transferred; then the todo they
 * became stands in for them. A note that names no list sends them to the
 * inbox, under the empty list ID.
 */

/**
 * A list's tasks from Notes, those whose note names no list for `''`, or
 * every one for the inbox when `listId` is left out; null until a snapshot
 * with list tasks arrives.
 */
export const noteListTasks = query({
  args: { listId: v.optional(v.string()) },
  returns: v.union(
    v.null(),
    v.object({ tasks: v.array(noteListTaskValidator), syncedAt: v.number() }),
  ),
  handler: async (ctx, { listId }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    const snapshot = await ctx.db
      .query('noteCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', user._id))
      .unique()
    if (!snapshot?.listTasks) return null
    const tasks = []
    for (const task of snapshot.listTasks) {
      if (listId !== undefined && task.listId !== listId) continue
      // Transferred here already, before Notes' next snapshot says so.
      const row = await entryRow(ctx, user._id, task.entryId)
      const todo = row?.todoId ? await ctx.db.get(row.todoId) : null
      if (todo && !todo.deleted) continue
      tasks.push(task)
    }
    return { tasks, syncedAt: snapshot.syncedAt }
  },
})

/**
 * The local IDs of todos transferred from Notes. A recurring todo's later
 * occurrences carry the first one's ID as their `seriesId`.
 *
 * Only for app builds from before `isFromNotes`, which needs no query.
 */
export const fromNotes = query({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return []
    const rows = await ctx.db
      .query('noteEntries')
      .withIndex('by_createdBy_and_entryId', (q) => q.eq('createdBy', user._id))
      .take(2000)
    const ids = []
    for (const row of rows) {
      if (!row.todoId) continue
      if (row.seriesRoot) ids.push(row.seriesRoot)
      else {
        const todo = await ctx.db.get(row.todoId)
        if (todo) ids.push(todo.clientId ?? todo._id)
      }
    }
    return ids
  },
})
