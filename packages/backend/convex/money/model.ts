import type { QueryCtx } from '../_generated/server'
import type { MoneyItem } from './validators'

/** Where the Money app lives: its Convex HTTP API and its web app. */
export const moneyApiUrl = () => process.env.MONEY_API_URL
export const moneyAppUrl = () => process.env.MONEY_APP_URL

export async function moneyLinkFor(ctx: QueryCtx, owner: string) {
  return ctx.db
    .query('moneyLinks')
    .withIndex('by_createdBy', (q) => q.eq('createdBy', owner))
    .unique()
}

/** Money's items field by field, so an older or newer Money deployment still fits. */
export function moneyItems(items: Array<Record<string, unknown>>): Array<MoneyItem> {
  return items.slice(0, 300).flatMap((item) => {
    const dueDate = String(item.dueDate ?? '')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || typeof item.id !== 'string') return []
    return [
      {
        id: item.id,
        kind: item.kind === 'loan' ? ('loan' as const) : ('bill' as const),
        title: String(item.title ?? ''),
        dueDate,
        amount: String(item.amount ?? ''),
        income: item.income === true,
        autoPost: item.autoPost === true,
      },
    ]
  })
}
