/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api, internal } from '../_generated/api'
import { moneyItems } from './model'
import type { QueryCtx } from '../_generated/server'

vi.mock('../auth', () => ({
  authComponent: {
    getAuthUser: async (ctx: QueryCtx) => {
      const identity = await ctx.auth.getUserIdentity()
      if (!identity) throw new Error('Unauthenticated')
      return { _id: identity.subject }
    },
    safeGetAuthUser: async (ctx: QueryCtx) => {
      const identity = await ctx.auth.getUserIdentity()
      return identity ? { _id: identity.subject } : null
    },
  },
}))
const modules = import.meta.glob('/convex/**/*.*s')

const rent = { id: 'bill-1', kind: 'bill', title: 'Rent', dueDate: '2026-11-01', amount: 'MK 120,000', income: false, autoPost: false }

describe('Money link', () => {
  it('redeems a code once and keeps only the newest snapshot', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.money.mutations.storeConnect, { owner: 'user-a', state: 'state-0123456789abcdef', codeHash: 'code-hash' })
    const args = { codeHash: 'code-hash', state: 'state-0123456789abcdef', tokenHash: 'token-hash', moneyToken: 'm'.repeat(40) }
    expect(await t.mutation(internal.money.mutations.redeemCode, args)).toBe('user-a')
    expect(await t.mutation(internal.money.mutations.redeemCode, args)).toBeNull()

    await t.mutation(internal.money.mutations.storeMoneyCalendar, { owner: 'user-a', items: moneyItems([rent]), takenAt: 20 })
    await t.mutation(internal.money.mutations.storeMoneyCalendar, { owner: 'user-a', items: [], takenAt: 10 })
    const calendar = await t.withIdentity({ subject: 'user-a' }).query(api.money.queries.moneyCalendar, {})
    expect(calendar?.items.map((item) => item.title)).toEqual(['Rent'])
    expect(await t.withIdentity({ subject: 'user-b' }).query(api.money.queries.moneyCalendar, {})).toBeNull()
  })

  it('drops malformed items from Money', () => {
    expect(moneyItems([{ ...rent, dueDate: 'soon' }, { title: 'No id', dueDate: '2026-11-01' }, rent])).toHaveLength(1)
  })
})
