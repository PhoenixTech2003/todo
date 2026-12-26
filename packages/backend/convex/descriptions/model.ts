import { find } from '../sync/model'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import type { Doc } from '../_generated/dataModel'

/** The caller's todo by local or server ID, once it has synced. */
export async function ownedTodo(ctx: QueryCtx, owner: string, todoId: string) {
  return (await find(ctx, 'todos', owner, todoId)) as Doc<'todos'> | null
}

/**
 * A recurring todo's next occurrence starts with the description its
 * predecessor had. Both seed from the same legacy text, so the copied seed
 * change deduplicates against the one devices build.
 */
export async function carryDescription(
  ctx: MutationCtx,
  owner: string,
  todo: Doc<'todos'>,
) {
  const index = todo.recurrenceIndex ?? 0
  if (!todo.seriesId || index < 1 || todo.descriptionVersion) return
  // Skipped and silenced occurrences leave gaps, so look back for the last.
  let previous: Doc<'todos'> | null = null
  for (let at = index - 1; !previous && at > 0 && at > index - 1000; at--)
    previous = await ownedTodo(ctx, owner, `recurrence:${todo.seriesId}:${at}`)
  previous ??= await ownedTodo(ctx, owner, todo.seriesId)
  if (!previous?.descriptionVersion) return
  const rows = await ctx.db
    .query('todoDescriptionChanges')
    .withIndex('by_todoId_and_sequence', (q) => q.eq('todoId', previous._id))
    .take(1000)
  for (const [position, row] of rows.entries())
    await ctx.db.insert('todoDescriptionChanges', {
      todoId: todo._id,
      hash: row.hash,
      data: row.data,
      sequence: position + 1,
    })
  if (rows.length)
    await ctx.db.patch(todo._id, { descriptionVersion: rows.length })
}
