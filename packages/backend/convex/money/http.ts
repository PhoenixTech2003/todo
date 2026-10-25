import { httpAction } from '../_generated/server'
import { internal } from '../_generated/api'
import { secret, sha256 } from '../notes/model'
import { moneyItems } from './model'
import type { ActionCtx } from '../_generated/server'

/**
 * The endpoints Money calls. Each request carries the token Money received
 * when the user connected the two apps, except the exchange that issues it.
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fail = (message: string, status = 400) => json({ error: message }, status)

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null
  } catch {
    return null
  }
}

async function ownerOf(ctx: ActionCtx, request: Request) {
  const token = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1]
  if (!token) return null
  return ctx.runQuery(internal.money.queries.ownerForToken, { tokenHash: await sha256(token) })
}

/** Money trades the one-time code for its token and hands over its own. */
export const exchange = httpAction(async (ctx, request) => {
  const body = await readBody(request)
  const { code, state, moneyToken } = body ?? {}
  if (typeof code !== 'string' || typeof state !== 'string' || typeof moneyToken !== 'string' || moneyToken.length < 32)
    return fail('Send a code, its state and a Money token')
  const token = secret()
  const owner = await ctx.runMutation(internal.money.mutations.redeemCode, {
    codeHash: await sha256(code),
    state,
    tokenHash: await sha256(token),
    moneyToken,
  })
  return owner ? json({ token }) : fail('This code has expired or was already used', 401)
})

/** Money's bills and repayments, and whether today is logged, sent after each change. */
export const calendarMirror = httpAction(async (ctx, request) => {
  const owner = await ownerOf(ctx, request)
  if (!owner) return fail('Not connected', 401)
  const body = await readBody(request)
  if (!Array.isArray(body?.items) || typeof body.takenAt !== 'number') return fail('Send the items and when they were read')
  const log = body.log as Record<string, unknown> | undefined
  await ctx.runMutation(internal.money.mutations.storeMoneyCalendar, {
    owner,
    items: moneyItems(body.items as Array<Record<string, unknown>>),
    log:
      log && typeof log.date === 'string' && typeof log.loggedToday === 'boolean'
        ? { date: log.date, loggedToday: log.loggedToday, streak: Number(log.streak) || 0, reminderTime: String(log.reminderTime ?? '20:00') }
        : undefined,
    takenAt: body.takenAt,
  })
  return json({ ok: true })
})

export const disconnect = httpAction(async (ctx, request) => {
  const owner = await ownerOf(ctx, request)
  if (owner) await ctx.runMutation(internal.money.mutations.forget, { owner })
  return json({ ok: true })
})
