import { v } from 'convex/values'
import { query } from '../_generated/server'
import { authComponent } from '../auth'
import { ownedTodo } from './model'

/** The latest change sequence, or null until the todo has synced. */
export const head = query({
  args: { todoId: v.string() },
  returns: v.union(v.number(), v.null()),
  handler: async (ctx, { todoId }) => {
    const user = await authComponent.safeGetAuthUser(ctx)
    if (!user) return null
    const todo = await ownedTodo(ctx, user._id, todoId)
    return todo ? (todo.descriptionVersion ?? 0) : null
  },
})

export const changes = query({
  args: { todoId: v.string(), after: v.number() },
  returns: v.union(
    v.null(),
    v.array(v.object({ sequence: v.number(), data: v.bytes() })),
  ),
  handler: async (ctx, { todoId, after }) => {
    const user = await authComponent.getAuthUser(ctx)
    const todo = await ownedTodo(ctx, user._id, todoId)
    if (!todo) return null
    // Page by bytes as well as rows: one change can be up to 500 KB.
    const rows: Array<{ sequence: number; data: ArrayBuffer }> = []
    let bytes = 0
    for await (const { sequence, data } of ctx.db
      .query('todoDescriptionChanges')
      .withIndex('by_todoId_and_sequence', (q) =>
        q.eq('todoId', todo._id).gt('sequence', after),
      )) {
      rows.push({ sequence, data })
      bytes += data.byteLength
      if (rows.length >= 256 || bytes >= 2_000_000) break
    }
    return rows
  },
})
