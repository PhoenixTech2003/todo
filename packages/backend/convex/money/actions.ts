import { ConvexError, v } from 'convex/values'
import { action } from '../_generated/server'
import { internal } from '../_generated/api'
import { authComponent } from '../auth'
import { secret, sha256 } from '../notes/model'
import { moneyApiUrl, moneyAppUrl, moneyItems } from './model'
import type { ActionCtx } from '../_generated/server'

/**
 * Approves Money's request to connect: To-do issues a one-time code and sends
 * the browser back to Money, which trades the code for its token.
 */
export const approveConnect = action({
  args: { state: v.string() },
  returns: v.string(),
  handler: async (ctx, { state }) => {
    const user = await authComponent.getAuthUser(ctx)
    const app = moneyAppUrl()
    if (!app) throw new ConvexError('Connecting to Money is not set up yet')
    if (!/^[\w-]{16,128}$/.test(state))
      throw new ConvexError('This connection link is broken. Start again from Money.')
    const code = secret()
    await ctx.runMutation(internal.money.mutations.storeConnect, {
      owner: user._id,
      state,
      codeHash: await sha256(code),
    })
    const url = new URL('/connect/todo', app)
    url.searchParams.set('code', code)
    url.searchParams.set('state', state)
    return url.toString()
  },
})

/** Sends a request to Money as `owner`; null when they are not connected. */
async function callMoney(ctx: ActionCtx, owner: string, path: string, body: unknown): Promise<unknown> {
  const api = moneyApiUrl()
  const token = await ctx.runQuery(internal.money.queries.moneyToken, { owner })
  if (!api || !token) return null
  const response = await fetch(new URL(path, api), {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (response.status === 401) {
    await ctx.runMutation(internal.money.mutations.forget, { owner })
    return null
  }
  const result: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message =
      result && typeof result === 'object' && 'error' in result && typeof result.error === 'string' ? result.error : null
    throw new ConvexError(message ?? 'Money could not be reached. Try again.')
  }
  return result
}

export const disconnect = action({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await authComponent.getAuthUser(ctx)
    await callMoney(ctx, user._id, '/link/disconnect', {}).catch(() => null)
    await ctx.runMutation(internal.money.mutations.forget, { owner: user._id })
    return null
  },
})

/** "Mark paid" on a Money bill shown in To-do's calendar. */
export const markBillPaid = action({
  args: { billId: v.string(), dueDate: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx)
    await markBillPaidFor(ctx, user._id, args)
    return null
  },
})

export async function markBillPaidFor(ctx: ActionCtx, owner: string, { billId, dueDate }: { billId: string; dueDate: string }) {
  const result = await callMoney(ctx, owner, '/todo/bill-paid', { billId, date: dueDate })
  if (!result) throw new ConvexError('Connect Money first')
  await ctx.runMutation(internal.money.mutations.dropItem, { owner, id: billId, dueDate })
}

/** Fills the first snapshot for a connection, or refreshes a stale one. */
export const syncMoneyCalendar = action({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await authComponent.getAuthUser(ctx)
    const body = (await callMoney(ctx, user._id, '/todo/snapshot', {})) as {
      items?: Array<Record<string, unknown>>
      log?: { date: string; loggedToday: boolean; streak: number; reminderTime: string }
      takenAt?: number
    } | null
    if (!body || !Array.isArray(body.items)) return null
    await ctx.runMutation(internal.money.mutations.storeMoneyCalendar, {
      owner: user._id,
      items: moneyItems(body.items),
      log: body.log,
      takenAt: typeof body.takenAt === 'number' ? body.takenAt : Date.now(),
    })
    return null
  },
})
