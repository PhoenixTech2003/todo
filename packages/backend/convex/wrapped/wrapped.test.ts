/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api, internal } from '../_generated/api'
import { storyCards, teaser } from './cards'
import { lastClosed, nextWrapAt, periodOf } from './period'
import type { QueryCtx } from '../_generated/server'
import type { Kind, SyncRecord } from '../sync/model'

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

const ZONE = 'Africa/Blantyre'

function setup() {
  const t = convexTest(schema, modules)
  const user = t.withIdentity({ subject: 'owner' })
  const write = (kind: Kind, id: string, fields: Partial<SyncRecord>) =>
    user.mutation(api.sync.mutations.write, {
      kind,
      id,
      fields,
      writeId: crypto.randomUUID(),
      createdAt: Date.now(),
    })
  return { t, user, write }
}

const at = (iso: string) => vi.setSystemTime(new Date(iso))

afterEach(() => {
  vi.useRealTimers()
})

describe('periods', () => {
  it('runs weeks Monday to Sunday and finds the last closed ones', () => {
    expect(periodOf('week', '2026-10-15')).toEqual({ start: '2026-10-12', end: '2026-10-18' })
    expect(lastClosed('week', '2026-10-19')).toEqual({ start: '2026-10-12', end: '2026-10-18' })
    expect(lastClosed('month', '2026-10-19')).toEqual({ start: '2026-09-01', end: '2026-09-30' })
  })

  it('runs years from 1 January and wraps the last one on the 1st', () => {
    expect(periodOf('year', '2026-10-15')).toEqual({ start: '2026-01-01', end: '2026-12-31' })
    expect(lastClosed('year', '2027-01-01')).toEqual({ start: '2026-01-01', end: '2026-12-31' })
    const newYearsEve = new Date('2026-12-31T08:00:00Z').getTime()
    expect(nextWrapAt(ZONE, '2026-12-31', newYearsEve)).toBe(new Date('2027-01-01T07:00:00Z').getTime())
  })

  it('wraps next on a Monday or the 1st at 09:00 local', () => {
    const now = new Date('2026-10-19T08:00:00Z').getTime() // Monday, 10:00 local
    // Past Monday's 09:00, so the 26th; but the 1st of November comes later.
    expect(nextWrapAt(ZONE, '2026-10-19', now)).toBe(new Date('2026-10-26T07:00:00Z').getTime())
    const sunday = new Date('2026-10-25T08:00:00Z').getTime()
    expect(nextWrapAt(ZONE, '2026-10-25', sunday)).toBe(new Date('2026-10-26T07:00:00Z').getTime())
    const friday = new Date('2026-10-30T08:00:00Z').getTime()
    expect(nextWrapAt(ZONE, '2026-10-30', friday)).toBe(new Date('2026-11-01T07:00:00Z').getTime())
  })
})

describe('completion marks', () => {
  it('stamps completion, clears it on reopening, and counts due dates pushed later', async () => {
    vi.useFakeTimers()
    at('2026-10-14T08:00:00Z')
    const { t, write } = setup()
    await write('todos', 'todo-0001', {
      title: 'Write report',
      status: 'pending',
      priority: 'high',
      dueDate: '2026-10-14',
    })
    await write('todos', 'todo-0001', { dueDate: '2026-10-16' })
    await write('todos', 'todo-0001', { dueDate: '2026-10-15' })
    await write('todos', 'todo-0001', { status: 'overdue' })
    at('2026-10-16T09:30:00Z')
    await write('todos', 'todo-0001', { status: 'completed' })
    let todo = await t.run((ctx) => ctx.db.query('todos').unique())
    expect(todo).toMatchObject({
      dueMoves: 1,
      overdueAt: new Date('2026-10-14T08:00:00Z').getTime(),
      completedAt: new Date('2026-10-16T09:30:00Z').getTime(),
    })
    await write('todos', 'todo-0001', { status: 'pending' })
    todo = await t.run((ctx) => ctx.db.query('todos').unique())
    expect(todo?.completedAt).toBeUndefined()
  })
})

describe('wraps', () => {
  async function seedWeek(write: ReturnType<typeof setup>['write']) {
    at('2026-10-12T06:00:00Z') // Monday 08:00 local
    await write('workspace', 'workspace-1', { title: 'Work' })
    await write('lists', 'list-0001', { title: 'Launch', workspaceId: 'workspace-1' })
    for (const [id, priority] of [
      ['todo-a001', 'high'],
      ['todo-a002', 'high'],
      ['todo-a003', 'low'],
    ] as const)
      await write('todos', id, {
        title: id,
        status: 'pending',
        priority,
        listId: 'list-0001',
        dueDate: '2026-10-15',
        timeZone: ZONE,
      })
    await write('todos', 'todo-a004', { title: 'Inbox idea', status: 'pending', priority: 'none' })
    await write('habits', 'habit-001', { title: 'Run', frequency: 'daily', category: 'fitness' })
    // Thursday 09:00 local: two tasks done, on time.
    at('2026-10-15T07:00:00Z')
    await write('todos', 'todo-a001', { status: 'completed' })
    await write('todos', 'todo-a002', { status: 'completed' })
    for (const date of ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-16'])
      await write('habitCompletions', `completion:habit-001:${date}`, {
        habitId: 'habit-001',
        completedDate: date,
      })
  }

  it('saves last week’s wrap once and leaves an empty month out', async () => {
    vi.useFakeTimers()
    const { t, user, write } = setup()
    await seedWeek(write)
    at('2026-10-19T08:00:00Z')
    await user.mutation(api.planner.mutations.ensureSettings, { timeZone: ZONE })

    await t.mutation(internal.wrapped.mutations.runDue, {})
    const settings = await t.run((ctx) => ctx.db.query('planSettings').unique())
    expect(settings?.wrapAt).toBe(new Date('2026-10-26T07:00:00Z').getTime())
    await t.mutation(internal.wrapped.mutations.generate, { owner: 'owner', timeZone: ZONE })
    await t.mutation(internal.wrapped.mutations.generate, { owner: 'owner', timeZone: ZONE })

    const wraps = await user.query(api.wrapped.queries.list, {})
    expect(wraps).toHaveLength(1)
    const [wrap] = wraps
    expect(await user.query(api.wrapped.queries.latest, {})).toEqual(wrap)
    expect(wrap).toMatchObject({ period: 'week', start: '2026-10-12', end: '2026-10-18' })
    expect(wrap.stats.tasks).toMatchObject({
      created: 4,
      completed: 2,
      due: 3,
      dueDone: 2,
      onTime: 2,
      late: 0,
      inbox: 1,
      filed: 3,
      highCreated: 2,
      highDone: 2,
      priority: { high: 2, medium: 0, low: 0, none: 0 },
      lists: [{ title: 'Launch', place: 'Work', count: 2 }],
    })
    // Both finished on Thursday at 09:00 local.
    expect(wrap.stats.tasks.byWeekday[3]).toBe(2)
    expect(wrap.stats.tasks.byHour[9]).toBe(2)
    expect(wrap.stats.habits).toMatchObject({
      checkIns: 4,
      bestStreak: { title: 'Run', count: 3 },
      perHabit: [{ title: 'Run', done: 4, possible: 7 }],
    })

    const cards = storyCards(wrap)
    expect(cards[0]).toMatchObject({ kind: 'intro', title: 'Your week, wrapped' })
    expect(cards.map((c) => c.id)).toEqual(
      expect.arrayContaining(['completed', 'priority', 'weekday', 'check-ins', 'heatmap', 'streak', 'summary']),
    )
    expect(cards[cards.length - 2]).toMatchObject({ kind: 'persona', title: 'The Steady Hand' })
    expect(teaser(wrap.stats)).toBe(
      'You finished 2 tasks, checked in 4 times and kept a 3-day streak. Tap to unwrap it.',
    )
  })

  it('wraps the year on 1 January and leaves its quiet month and week out', async () => {
    vi.useFakeTimers()
    const { user, t, write } = setup()
    await seedWeek(write)
    at('2027-01-01T07:30:00Z')
    await t.mutation(internal.wrapped.mutations.generate, { owner: 'owner', timeZone: ZONE })
    const wraps = await user.query(api.wrapped.queries.list, {})
    expect(wraps.map((w) => [w.period, w.start])).toEqual([['year', '2026-01-01']])
    expect(wraps[0].stats.tasks.completed).toBe(2)
    expect(wraps[0].stats.habits.days).toHaveLength(365)
    const cards = storyCards(wraps[0])
    expect(cards[0]).toMatchObject({ title: 'Your 2026, wrapped', kicker: '2026' })
    expect(cards.find((c) => c.id === 'heatmap')).toMatchObject({
      kind: 'bars',
      title: 'October was your best habit month',
    })
  })

  it('previews the week in progress', async () => {
    vi.useFakeTimers()
    const { user, write } = setup()
    await seedWeek(write)
    await user.mutation(api.planner.mutations.ensureSettings, { timeZone: ZONE })
    const preview = await user.query(api.wrapped.queries.preview, {
      period: 'week',
      today: '2026-10-15',
      now: Date.now(),
    })
    expect(preview?.stats.tasks.completed).toBe(2)
    // Monday to Thursday could have been done so far.
    expect(preview?.stats.habits.perHabit[0]).toMatchObject({ done: 3, possible: 4 })
    expect(storyCards(preview!, true)[0]).toMatchObject({ title: 'Your week so far' })
  })

  it('tells habits to break apart from check-ins, with their slip reasons', async () => {
    vi.useFakeTimers()
    const { t, user, write } = setup()
    await seedWeek(write)
    at('2026-10-12T06:00:00Z')
    await write('habits', 'habit-002', {
      title: 'Doomscrolling',
      frequency: 'daily',
      category: 'mindfulness',
      goal: 'break',
    })
    for (const [date, reason] of [
      ['2026-10-13', 'Bored'],
      ['2026-10-15', 'bored '],
      ['2026-10-17', 'Late night'],
    ])
      await write('habitCompletions', `completion:habit-002:${date}`, {
        habitId: 'habit-002',
        completedDate: date,
        reason,
      })
    at('2026-10-19T08:00:00Z')
    await t.mutation(internal.wrapped.mutations.generate, { owner: 'owner', timeZone: ZONE })
    const [wrap] = await user.query(api.wrapped.queries.list, {})

    // Slips are not check-ins.
    expect(wrap.stats.habits).toMatchObject({ checkIns: 4, active: 1 })
    expect(wrap.stats.breaking).toEqual({
      active: 1,
      cleanDays: 4,
      slips: 3,
      slipsPrev: 0,
      perHabit: [{ title: 'Doomscrolling', clean: 4, possible: 7, slips: 3, best: 1 }],
      reasons: [
        { title: 'bored', count: 2 },
        { title: 'Late night', count: 1 },
      ],
    })
    const cards = storyCards(wrap)
    expect(cards.map((c) => c.id)).toEqual(expect.arrayContaining(['clean-days', 'breaking', 'triggers']))
    expect(cards.find((c) => c.id === 'triggers')).toMatchObject({
      title: 'Most slips came from “bored”',
    })
  })

  it('keeps one person’s wraps from another', async () => {
    vi.useFakeTimers()
    const { t, write } = setup()
    await seedWeek(write)
    at('2026-10-19T08:00:00Z')
    await t.mutation(internal.wrapped.mutations.generate, { owner: 'owner', timeZone: ZONE })
    const [wrap] = await t.run((ctx) => ctx.db.query('wraps').collect())
    const stranger = t.withIdentity({ subject: 'someone-else' })
    expect(await stranger.query(api.wrapped.queries.get, { wrapId: wrap._id })).toBeNull()
    expect(await stranger.query(api.wrapped.queries.list, {})).toEqual([])
    expect(await stranger.query(api.wrapped.queries.latest, {})).toBeNull()
  })
})
