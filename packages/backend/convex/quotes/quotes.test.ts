/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api, internal } from '../_generated/api'
import { breakSeed, pickQuote } from './pick'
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

const quote = (
  _id: string,
  priority: 'high' | 'medium' | 'low' | 'none',
  favourite = false,
) => ({ _id, priority, favourite })

describe('pickQuote', () => {
  const quotes = [quote('a', 'high'), quote('b', 'none', true), quote('c', 'low')]

  it('picks the same quote for the same break, whatever the order', () => {
    for (let seed = 0; seed < 50; seed++)
      expect(pickQuote([...quotes].reverse(), seed * 7919, false)?._id).toBe(
        pickQuote(quotes, seed * 7919, false)?._id,
      )
  })

  it('brings up higher priority quotes more often', () => {
    const counts: Record<string, number> = { a: 0, b: 0, c: 0 }
    for (let i = 0; i < 7000; i++)
      counts[pickQuote(quotes, 1_700_000_000_000 + i * 60_000, false)!._id]++
    // Weights 4 : 1 : 2.
    expect(counts.a).toBeGreaterThan(counts.c)
    expect(counts.c).toBeGreaterThan(counts.b)
  })

  it('keeps to favourites when asked, and has nothing without quotes', () => {
    expect(pickQuote(quotes, 42, true)?._id).toBe('b')
    expect(pickQuote([quote('a', 'high')], 42, true)).toBeUndefined()
    expect(pickQuote([], 42, false)).toBeUndefined()
  })

  it('has a seed only during a break', () => {
    expect(breakSeed({ phase: 'focus', status: 'running' })).toBeUndefined()
    expect(
      breakSeed({ phase: 'shortBreak', status: 'waiting', focusEndedAt: 5 }),
    ).toBe(5)
  })
})

describe('quotes', () => {
  const setup = () => {
    const t = convexTest(schema, modules)
    return {
      t,
      user: t.withIdentity({ subject: 'me' }),
      other: t.withIdentity({ subject: 'someone' }),
    }
  }

  it('adds, edits, sorts and deletes quotes', async () => {
    const { user } = setup()
    const first = await user.mutation(api.quotes.mutations.create, {
      text: '  Rest is part of the work. ',
      author: 'Me',
    })
    await user.mutation(api.quotes.mutations.create, {
      text: 'Begin anywhere.',
      priority: 'high',
    })
    await expect(
      user.mutation(api.quotes.mutations.create, { text: '   ' }),
    ).rejects.toThrow()
    await user.mutation(api.quotes.mutations.update, {
      quoteId: first,
      favourite: true,
      author: '',
    })
    const list = await user.query(api.quotes.queries.list, {})
    expect(list.map((q) => [q.text, q.author, q.favourite])).toEqual([
      ['Rest is part of the work.', undefined, true],
      ['Begin anywhere.', undefined, false],
    ])
    await user.mutation(api.quotes.mutations.remove, { quoteId: first })
    expect(await user.query(api.quotes.queries.list, {})).toHaveLength(1)
  })

  it("keeps people out of each other's quotes", async () => {
    const { t, user, other } = setup()
    const quoteId = await user.mutation(api.quotes.mutations.create, {
      text: 'Mine',
    })
    await expect(
      other.mutation(api.quotes.mutations.remove, { quoteId }),
    ).rejects.toThrow()
    expect(await other.query(api.quotes.queries.list, {})).toEqual([])
    await expect(
      t.mutation(internal.agent.quotes.update, {
        owner: 'someone',
        quoteId,
        text: 'Theirs',
      }),
    ).rejects.toThrow()
    expect(
      await t.query(internal.agent.quotes.list, { owner: 'me' }),
    ).toMatchObject([{ quoteId, text: 'Mine', author: null }])
  })
})
