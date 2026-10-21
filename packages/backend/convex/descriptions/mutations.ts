import { ConvexError, v } from 'convex/values'
import { mutation } from '../_generated/server'
import { authComponent } from '../auth'
import { ownedTodo } from './model'

/**
 * Appends Automerge changes in order and returns each one's sequence; a
 * retried change is found by its hash and keeps its first sequence. Null
 * until the todo has synced.
 */
export const append = mutation({
  args: { todoId: v.string(), changes: v.array(v.bytes()) },
  returns: v.union(v.array(v.number()), v.null()),
  handler: async (ctx, { todoId, changes }) => {
    const user = await authComponent.getAuthUser(ctx)
    const todo = await ownedTodo(ctx, user._id, todoId)
    if (!todo) return null
    if (todo.deleted) throw new ConvexError('This todo was deleted')
    if (
      changes.length > 1000 ||
      changes.reduce((total, data) => total + data.byteLength, 0) > 4_000_000
    )
      throw new ConvexError('Too many edits in one save. Try again.')
    let version = todo.descriptionVersion ?? 0
    const sequences: Array<number> = []
    for (const data of changes) {
      if (data.byteLength > 500_000)
        throw new ConvexError('This edit is too large. Paste smaller sections.')
      const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
      const hash = Array.from(digest, (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('')
      const existing = await ctx.db
        .query('todoDescriptionChanges')
        .withIndex('by_todoId_and_hash', (q) =>
          q.eq('todoId', todo._id).eq('hash', hash),
        )
        .unique()
      if (existing) {
        sequences.push(existing.sequence)
        continue
      }
      version += 1
      await ctx.db.insert('todoDescriptionChanges', {
        todoId: todo._id,
        data,
        hash,
        sequence: version,
      })
      sequences.push(version)
    }
    if (version !== (todo.descriptionVersion ?? 0))
      await ctx.db.patch(todo._id, { descriptionVersion: version })
    return sequences
  },
})
