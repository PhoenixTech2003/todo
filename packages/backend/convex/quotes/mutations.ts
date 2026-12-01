import { v } from 'convex/values'
import { mutation } from '../_generated/server'
import { authComponent } from '../auth'
import { quoteCommands } from './model'
import { quoteEdit } from './validators'
import type { MutationCtx } from '../_generated/server'

const me = async (ctx: MutationCtx) =>
  (await authComponent.getAuthUser(ctx))._id

export const create = mutation({
  args: { ...quoteEdit, text: v.string() },
  handler: async (ctx, args) =>
    quoteCommands.create(ctx, await me(ctx), args),
})

export const update = mutation({
  args: { quoteId: v.id('quotes'), ...quoteEdit },
  handler: async (ctx, { quoteId, ...edit }) =>
    quoteCommands.update(ctx, await me(ctx), quoteId, edit),
})

export const remove = mutation({
  args: { quoteId: v.id('quotes') },
  handler: async (ctx, { quoteId }) =>
    quoteCommands.remove(ctx, await me(ctx), quoteId),
})
