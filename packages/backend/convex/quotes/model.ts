import { ConvexError } from 'convex/values'
import { byStanding } from './pick'
import type { Priority } from '../planner/validators'
import type { MutationCtx, QueryCtx } from '../_generated/server'

const MAX_QUOTES = 500
const MAX_TEXT = 1000
const MAX_AUTHOR = 200

export type QuoteEdit = {
  text?: string
  /** Empty clears it. */
  author?: string
  priority?: Priority
  favourite?: boolean
}

/** Every quote, favourites first, then by priority. */
export async function quotesOf(ctx: QueryCtx, owner: string) {
  const rows = await ctx.db
    .query('quotes')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .take(MAX_QUOTES)
  return rows.sort(byStanding)
}

function cleaned({ text, author, ...rest }: QuoteEdit) {
  const fields: QuoteEdit = { ...rest }
  if (text !== undefined) {
    fields.text = text.trim()
    if (!fields.text) throw new ConvexError('Write the quote first.')
    if (fields.text.length > MAX_TEXT)
      throw new ConvexError(`Keep a quote under ${MAX_TEXT} characters.`)
  }
  if (author !== undefined) {
    fields.author = author.trim() || undefined
    if (author.length > MAX_AUTHOR)
      throw new ConvexError(`Keep the author under ${MAX_AUTHOR} characters.`)
  }
  return fields
}

/** The quote `id` names, if it is `owner`'s. */
async function own(ctx: MutationCtx, owner: string, id: string) {
  const quoteId = ctx.db.normalizeId('quotes', id)
  const quote = quoteId && (await ctx.db.get(quoteId))
  if (!quote || quote.createdBy !== owner)
    throw new ConvexError('No quote with that ID')
  return quote
}

/** The quote commands, shared by the app's screens and MCP agents. */
export const quoteCommands = {
  async create(
    ctx: MutationCtx,
    owner: string,
    edit: QuoteEdit & { text: string },
  ) {
    const count = (
      await ctx.db
        .query('quotes')
        .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
        .take(MAX_QUOTES)
    ).length
    if (count >= MAX_QUOTES)
      throw new ConvexError(`You can keep up to ${MAX_QUOTES} quotes.`)
    const { text, ...fields } = cleaned(edit)
    return ctx.db.insert('quotes', {
      createdBy: owner,
      text: text ?? '',
      favourite: false,
      priority: 'none',
      ...fields,
    })
  },
  async update(ctx: MutationCtx, owner: string, id: string, edit: QuoteEdit) {
    const quote = await own(ctx, owner, id)
    await ctx.db.patch(quote._id, cleaned(edit))
  },
  async remove(ctx: MutationCtx, owner: string, id: string) {
    const quote = await own(ctx, owner, id)
    await ctx.db.delete(quote._id)
  },
}
