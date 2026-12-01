import { v } from 'convex/values'
import { internalMutation, internalQuery } from '../_generated/server'
import { quoteCommands, quotesOf } from '../quotes/model'
import { quoteEdit } from '../quotes/validators'

/** The focus page's break quotes for MCP agents. */

const owner = v.string()

export const list = internalQuery({
  args: { owner },
  handler: async (ctx, { owner }) =>
    (await quotesOf(ctx, owner)).map(
      ({ _id, text, author, favourite, priority }) => ({
        quoteId: _id,
        text,
        author: author ?? null,
        favourite,
        priority,
      }),
    ),
})

export const create = internalMutation({
  args: { owner, ...quoteEdit, text: v.string() },
  handler: async (ctx, { owner, ...edit }) =>
    quoteCommands.create(ctx, owner, edit),
})

export const update = internalMutation({
  args: { owner, quoteId: v.string(), ...quoteEdit },
  handler: async (ctx, { owner, quoteId, ...edit }) =>
    quoteCommands.update(ctx, owner, quoteId, edit),
})

export const remove = internalMutation({
  args: { owner, quoteId: v.string() },
  handler: async (ctx, { owner, quoteId }) =>
    quoteCommands.remove(ctx, owner, quoteId),
})
