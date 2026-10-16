import { v } from 'convex/values'
import { internalQuery, query } from '../_generated/server'
import { authComponent } from '../auth'
import { allLive } from '../planner/model'
import { linkFor } from './model'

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
          .map((list) => ({ id: list.clientId ?? list._id, title: list.title })),
      }))
      .sort((a, b) => a.title.localeCompare(b.title))
  },
})
