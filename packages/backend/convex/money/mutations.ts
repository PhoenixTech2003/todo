import { v } from 'convex/values'
import { internalMutation } from '../_generated/server'
import { moneyItemValidator, moneyLogValidator } from './validators'

const CODE_LIFETIME = 10 * 60_000

/** Records an approved connection until Money redeems its code. */
export const storeConnect = internalMutation({
  args: { owner: v.string(), state: v.string(), codeHash: v.string() },
  returns: v.null(),
  handler: async (ctx, { owner, state, codeHash }) => {
    const link = await ctx.db
      .query('moneyLinks')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    const fields = { state, codeHash, codeExpiresAt: Date.now() + CODE_LIFETIME }
    // A new connection replaces the old one; its tokens stop working.
    if (link) await ctx.db.replace(link._id, { createdBy: owner, ...fields })
    else await ctx.db.insert('moneyLinks', { createdBy: owner, ...fields })
    return null
  },
})

/** Trades a one-time code for the connection's tokens. */
export const redeemCode = internalMutation({
  args: {
    codeHash: v.string(),
    state: v.string(),
    tokenHash: v.string(),
    moneyToken: v.string(),
  },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, args) => {
    const link = await ctx.db
      .query('moneyLinks')
      .withIndex('by_codeHash', (q) => q.eq('codeHash', args.codeHash))
      .unique()
    if (!link || link.state !== args.state || (link.codeExpiresAt ?? 0) < Date.now())
      return null
    await ctx.db.patch(link._id, {
      codeHash: undefined,
      codeExpiresAt: undefined,
      tokenHash: args.tokenHash,
      moneyToken: args.moneyToken,
      connectedAt: Date.now(),
    })
    return link.createdBy
  },
})

export const forget = internalMutation({
  args: { owner: v.string() },
  returns: v.null(),
  handler: async (ctx, { owner }) => {
    const link = await ctx.db
      .query('moneyLinks')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    if (link) await ctx.db.delete(link._id)
    const calendar = await ctx.db
      .query('moneyCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    if (calendar) await ctx.db.delete(calendar._id)
    return null
  },
})

/** Keeps the snapshot Money sent, unless a newer one already arrived. */
export const storeMoneyCalendar = internalMutation({
  args: {
    owner: v.string(),
    items: v.array(moneyItemValidator),
    log: v.optional(moneyLogValidator),
    takenAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { owner, items, log, takenAt }) => {
    const current = await ctx.db
      .query('moneyCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    if (!current)
      await ctx.db.insert('moneyCalendars', { createdBy: owner, items, log, syncedAt: takenAt })
    else if (current.syncedAt <= takenAt)
      await ctx.db.patch(current._id, { items, log, syncedAt: takenAt })
    return null
  },
})

/** Takes a bill off the calendar at once after "Mark paid", before Money's next snapshot. */
export const dropItem = internalMutation({
  args: { owner: v.string(), id: v.string(), dueDate: v.string() },
  returns: v.null(),
  handler: async (ctx, { owner, id, dueDate }) => {
    const current = await ctx.db
      .query('moneyCalendars')
      .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
      .unique()
    if (current)
      await ctx.db.patch(current._id, {
        items: current.items.filter((item) => !(item.id === id && item.dueDate === dueDate)),
      })
    return null
  },
})
