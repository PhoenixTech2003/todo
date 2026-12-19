/// <reference types="vite/client" />
import { describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api } from '../_generated/api'
import { storyCards } from '../wrapped/cards'
import { CHALLENGES, GROUPS, challengeOf } from './challenges'
import { BOOK_QUOTES } from './quotes'
import { pick, streakOf } from './model'
import type { WrapStats } from '../wrapped/validators'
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

const setup = async () => {
  const t = convexTest(schema, modules)
  const me = t.withIdentity({ subject: 'me' })
  await me.mutation(api.planner.mutations.ensureSettings, { timeZone: 'Africa/Blantyre' })
  return { t, me }
}

describe('the library', () => {
  it('has 68 challenges with unique IDs, each in a known group', () => {
    expect(CHALLENGES).toHaveLength(68)
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(68)
    for (const c of CHALLENGES) expect(GROUPS[c.group]).toBeDefined()
  })
})

describe('pick', () => {
  it('never repeats a challenge until every one has come up', () => {
    let settings = { disabled: [] as Array<string>, used: [] as Array<string> }
    const seen = new Set<string>()
    for (let i = 0; i < CHALLENGES.length; i++) {
      const { challengeId, used } = pick(settings)
      expect(seen.has(challengeId)).toBe(false)
      seen.add(challengeId)
      settings = { ...settings, used }
    }
    // A new round starts afresh.
    expect(pick(settings).used).toHaveLength(1)
  })

  it('leaves out switched-off challenges and the one being swapped', () => {
    const disabled = CHALLENGES.slice(0, 66).map((c) => c.id)
    for (let i = 0; i < 20; i++) {
      const { challengeId } = pick({ disabled, used: [] }, CHALLENGES[66].id)
      expect(challengeId).toBe(CHALLENGES[67].id)
    }
  })
})

describe('streakOf', () => {
  const day = (date: string, status: 'done' | 'pending' | 'skipped') => ({ date, status })
  it('counts done days up to today, waiting on a pending today', () => {
    const days = [day('2026-12-17', 'done'), day('2026-12-18', 'done'), day('2026-12-19', 'pending')]
    expect(streakOf(days, '2026-12-19')).toBe(2)
    expect(streakOf([...days.slice(0, 2), day('2026-12-19', 'done')], '2026-12-19')).toBe(3)
    expect(streakOf([day('2026-12-16', 'done')], '2026-12-19')).toBe(0)
  })
})

describe('the day’s challenge', () => {
  it('adds the book’s quotes once, with the settings', async () => {
    const { me } = await setup()
    await me.mutation(api.planner.mutations.ensureSettings, { timeZone: 'Europe/London' })
    const quotes = await me.query(api.quotes.queries.list, {})
    expect(quotes).toHaveLength(BOOK_QUOTES.length)
  })

  it('is chosen once a day, and swapped only once', async () => {
    const { me } = await setup()
    const date = '2026-12-19'
    await me.mutation(api.stoic.mutations.start, { date })
    await me.mutation(api.stoic.mutations.start, { date })
    const first = (await me.query(api.stoic.queries.overview, { today: date }))!
    expect(first.today?.challenge).toBeTruthy()
    expect(first.stats.left).toBe(67)

    await me.mutation(api.stoic.mutations.reroll, { date })
    const second = (await me.query(api.stoic.queries.overview, { today: date }))!
    expect(second.today?.challenge?.id).not.toBe(first.today?.challenge?.id)
    expect(second.stats.left).toBe(67)
    await expect(me.mutation(api.stoic.mutations.reroll, { date })).rejects.toThrow(/already/)
  })

  it('keeps the status and the evening review', async () => {
    const { me } = await setup()
    const date = '2026-12-19'
    await me.mutation(api.stoic.mutations.start, { date })
    await me.mutation(api.stoic.mutations.setStatus, { date, status: 'done' })
    await me.mutation(api.stoic.mutations.review, {
      date,
      grade: 'B',
      journal: '  Build failed twice; stayed calm the second time.  ',
    })
    const { today, stats } = (await me.query(api.stoic.queries.overview, { today: date }))!
    expect(today).toMatchObject({
      status: 'done',
      grade: 'B',
      journal: 'Build failed twice; stayed calm the second time.',
      reviewed: true,
    })
    expect(stats).toMatchObject({ streak: 1, average: 'B' })
    await expect(me.mutation(api.stoic.mutations.reroll, { date })).rejects.toThrow(
      /haven’t finished/,
    )
  })

  it('draws only from the challenges left on', async () => {
    const { me } = await setup()
    for (const c of CHALLENGES.slice(1))
      await me.mutation(api.stoic.mutations.setEnabled, { challengeId: c.id, enabled: false })
    await expect(
      me.mutation(api.stoic.mutations.setEnabled, { challengeId: CHALLENGES[0].id, enabled: false }),
    ).rejects.toThrow(/at least one/)
    await me.mutation(api.stoic.mutations.start, { date: '2026-12-19' })
    const { today } = (await me.query(api.stoic.queries.overview, { today: '2026-12-19' }))!
    expect(today?.challenge?.id).toBe(CHALLENGES[0].id)
  })

  it('rejects push times that aren’t HH:mm', async () => {
    const { me } = await setup()
    await expect(me.mutation(api.stoic.mutations.saveTimes, { morning: '7am' })).rejects.toThrow()
    await me.mutation(api.stoic.mutations.saveTimes, { morning: '06:30' })
    const overview = (await me.query(api.stoic.queries.overview, { today: '2026-12-19' }))!
    expect(overview.settings).toMatchObject({ morning: '06:30', evening: '21:00' })
  })
})

describe('the Stoic wrap card', () => {
  it('tells how many challenges were met', () => {
    const stats = {
      tasks: {
        created: 0, completed: 0, completedPrev: 0, deleted: 0, due: 0, dueDone: 0,
        priority: { high: 0, medium: 0, low: 0, none: 0 },
        highCreated: 0, highDone: 0, overdue: 0, onTime: 0, late: 0, inbox: 0, filed: 0,
        lists: [], subtasksDone: 0, subtasksPerTask: 0, series: [],
        byWeekday: [0, 0, 0, 0, 0, 0, 0], byHour: Array(24).fill(0),
      },
      habits: {
        checkIns: 0, checkInsPrev: 0, active: 0, days: [], byWeekday: [0, 0, 0, 0, 0, 0, 0],
        perHabit: [], categories: [], focus: { done: 0, possible: 0 },
      },
      plans: {
        accepted: 0, denied: 0, ignored: 0, streak: 0, planned: 0, doneOnDay: 0, done: 0,
        deep: 0, deepHigh: 0, rest: 0, restDone: 0,
      },
      notes: { sent: 0, finished: 0 },
      stoic: { given: 7, done: 5, skipped: 1, reviewed: 4, average: 'B', streak: 3 },
    } satisfies WrapStats
    const cards = storyCards({ period: 'week', start: '2026-12-07', end: '2026-12-13', stats })
    expect(cards.find((card) => card.id === 'stoic')).toMatchObject({
      value: '5 of 7',
      line: '3 days in a row at best. You graded 4 days, B on average.',
    })
  })
})

it('looks challenges up by ID', () => {
  expect(challengeOf('test-1')?.group).toBe('test')
  expect(challengeOf('nope')).toBeUndefined()
})
