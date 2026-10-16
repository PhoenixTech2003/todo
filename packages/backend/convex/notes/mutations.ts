import { ConvexError, v } from 'convex/values'
import { internalMutation } from '../_generated/server'
import { deletedAncestor, find } from '../sync/model'
import { insertNoteTask, taskEntryValidator, transferredValidator } from './model'
import type { Id } from '../_generated/dataModel'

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
    return null
  },
})

/** Sends a brainstorming note's tasks to one of the owner's lists. */
export const transfer = internalMutation({
  args: {
    owner: v.string(),
    noteId: v.string(),
    listId: v.string(),
    timeZone: v.string(),
    tasks: v.array(taskEntryValidator),
  },
  returns: v.array(transferredValidator),
  handler: async (ctx, args) => {
    const list = await find(ctx, 'lists', args.owner, args.listId)
    if (!list || (await deletedAncestor(ctx, 'lists', list)))
      throw new ConvexError('That To-do list no longer exists')
    const result = []
    for (const task of args.tasks) {
      if (!task.title.trim()) continue
      result.push(
        await insertNoteTask(ctx, args.owner, {
          noteId: args.noteId,
          listId: list._id as Id<'lists'>,
          timeZone: args.timeZone,
          task,
        }),
      )
    }
    return result
  },
})
