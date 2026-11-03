/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api, internal } from '../_generated/api'
import { storyCards } from '../wrapped/cards'
import { focusStats } from './stats'
import {
  DEFAULT_SETTINGS,
  clock,
  finish,
  firstHoursPomos,
  focusedMs,
  hoursAndMinutes,
  idleTimer,
  pause,
  resume,
  start,
  syncedOffset,
} from './timer'
import type { QueryCtx } from '../_generated/server'
import type { Doc } from '../_generated/dataModel'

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
const MINUTE = 60_000
const T0 = Date.UTC(2026, 9, 26, 6, 0)
const TODAY = '2026-10-26'

describe('the timer', () => {
  const s = DEFAULT_SETTINGS
  it('counts only the time worked, not pauses', () => {
    let state = start(idleTimer(s), s, T0, {})
    state = pause(state, T0 + 10 * MINUTE)
    expect(focusedMs(state, T0 + 30 * MINUTE)).toBe(10 * MINUTE)
    state = resume(state, s, T0 + 30 * MINUTE)
    expect(state.endsAt).toBe(T0 + 45 * MINUTE)
  })
  it('takes a long break after the fourth block, then starts a new row', () => {
    let state = start(idleTimer(s), s, T0, {})
    for (const expected of ['shortBreak', 'shortBreak', 'shortBreak']) {
      state = finish(state, s, T0)
      expect(state.phase).toBe(expected)
      state = finish(state, s, T0)
      expect(state.phase).toBe('focus')
    }
    state = finish(state, s, T0)
    expect(state.phase).toBe('longBreak')
    expect(state.cycleCount).toBe(4)
    state = finish(state, s, T0)
    expect(state.cycleCount).toBe(0)
  })
  it('starts a new row after a rest as long as a long break', () => {
    let state = start(idleTimer(s), s, T0, {})
    state = finish(state, s, T0 + 25 * MINUTE)
    state = finish(state, s, T0 + 30 * MINUTE)
    state = finish(resume(state, s, T0 + 31 * MINUTE), s, T0 + 56 * MINUTE)
    expect(state.cycleCount).toBe(2)
    // A short pause between blocks keeps the row going.
    expect(start(state, s, T0 + 60 * MINUTE, {}).cycleCount).toBe(2)
    // Coming back the next day starts over.
    expect(start(state, s, T0 + 24 * 60 * MINUTE, {}).cycleCount).toBe(0)
    const waiting = finish(state, s, T0 + 61 * MINUTE)
    expect(resume(waiting, s, T0 + 90 * MINUTE).cycleCount).toBe(0)
    // A block already under way is never cut short of its row.
    const paused = pause(start(state, s, T0 + 60 * MINUTE, {}), T0 + 61 * MINUTE)
    expect(resume(paused, s, T0 + 120 * MINUTE).cycleCount).toBe(2)
  })
  it('waits for a tap unless told to carry on', () => {
    const running = start(idleTimer(s), s, T0, {})
    expect(finish(running, s, T0).status).toBe('waiting')
    expect(
      finish(running, { ...s, autoStartBreaks: true }, T0).status,
    ).toBe('running')
  })
  it('fits the first 3 hours to the settings, breaks included', () => {
    expect(firstHoursPomos(s)).toBe(6)
    expect(
      firstHoursPomos({ ...s, focusMinutes: 50, shortBreakMinutes: 10 }),
    ).toBe(3)
    expect(
      firstHoursPomos({ ...s, focusMinutes: 180, shortBreakMinutes: 1 }),
    ).toBe(1)
  })
  it('ignores a clock reply that waited out a dropped connection', () => {
    // Sent, then held for 10 minutes while the connection was down.
    expect(syncedOffset(null, T0, T0 + 10 * MINUTE, T0 + 10 * MINUTE)).toBeNull()
    expect(syncedOffset(null, T0, T0 + 200, T0 + 3100)?.offset).toBe(3000)
  })
  it('moves off a slow first reply as soon as a quicker one comes', () => {
    // Measured: a new connection's 850ms reply reads 230ms out, the next 350ms ones don't.
    const first = syncedOffset(null, T0, T0 + 850, T0 + 655)
    expect(first?.offset).toBe(230)
    expect(syncedOffset(first, T0, T0 + 350, T0 + 175)?.offset).toBe(0)
  })
  it('keeps a good estimate through slower replies, but follows a real change', () => {
    const good = { offset: 3000, roundTrip: 200 }
    expect(syncedOffset(good, T0, T0 + 400, T0 + 3300)).toBe(good)
    expect(syncedOffset(good, T0, T0 + 400, T0 + 9200)?.offset).toBe(9000)
  })
  it('formats time', () => {
    expect(clock(25 * MINUTE)).toBe('25:00')
    expect(clock(1)).toBe('0:01')
    expect(clock(90 * MINUTE)).toBe('1:30:00')
    expect(hoursAndMinutes(750)).toBe('12h 30m')
    expect(hoursAndMinutes(45)).toBe('45m')
    expect(hoursAndMinutes(180)).toBe('3h')
  })
})

describe('focus statistics', () => {
  const session = (over: Partial<Doc<'pomodoroSessions'>>) =>
    ({
      createdBy: 'owner',
      startedAt: T0,
      date: TODAY,
      timeZone: 'UTC',
      focusedMs: 25 * MINUTE,
      outcome: 'completed',
      ...over,
    }) as Doc<'pomodoroSessions'>
  const range = { start: '2026-10-26', end: '2026-11-01' }
  const previous = { start: '2026-10-19', end: '2026-10-25' }
  it('counts a repeating task once and compares with the period before', () => {
    const stats = focusStats(
      [
        session({ taskId: 'a', seriesId: 's', taskTitle: 'Gym' }),
        session({ taskId: 'b', seriesId: 's', taskTitle: 'Gym' }),
        session({ taskId: 'c', taskTitle: 'Essay', focusedMs: 10 * MINUTE, outcome: 'stoppedEarly' }),
        session({ focusedMs: 5 * MINUTE }),
        session({ date: '2026-10-20', taskId: 'c' }),
      ],
      range,
      previous,
      () => undefined,
    )
    expect(stats.minutes).toBe(65)
    expect(stats.minutesPrev).toBe(25)
    expect(stats.pomos).toBe(3)
    expect(stats.stopped).toBe(1)
    expect(stats.unassignedMinutes).toBe(5)
    expect(stats.tasks[0]).toEqual({ title: 'Gym', minutes: 50, pomos: 2 })
  })
  it('reads the goal each day had, not today’s settings', () => {
    const stats = focusStats(
      [
        ...Array.from({ length: 2 }, () =>
          session({ planDate: TODAY, planTarget: 2 }),
        ),
        session({ date: '2026-10-27', planDate: '2026-10-27', planTarget: 6 }),
      ],
      range,
      previous,
      () => undefined,
    )
    expect(stats.deepDays).toBe(2)
    expect(stats.deepHit).toBe(1)
  })
  it('tells the story in a wrap', () => {
    const focus = focusStats(
      [session({ taskId: 'a', taskTitle: 'Essay', focusedMs: 70 * MINUTE })],
      range,
      previous,
      () => undefined,
    )
    const ids = storyCards({
      period: 'week',
      ...range,
      stats: { focus, tasks: EMPTY_TASKS, habits: EMPTY_HABITS, plans: EMPTY_PLANS, notes: { sent: 0, finished: 0 } },
    }).map((card) => card.id)
    expect(ids).toEqual(expect.arrayContaining(['focus-time', 'focus-tasks', 'focus-hour']))
  })
})

const EMPTY_TASKS = {
  created: 0, completed: 0, completedPrev: 0, deleted: 0, due: 0, dueDone: 0,
  priority: { high: 0, medium: 0, low: 0, none: 0 }, highCreated: 0, highDone: 0,
  overdue: 0, onTime: 0, late: 0, inbox: 0, filed: 0, lists: [], subtasksDone: 0,
  subtasksPerTask: 0, series: [], byWeekday: Array(7).fill(0), byHour: Array(24).fill(0),
}
const EMPTY_HABITS = {
  checkIns: 0, checkInsPrev: 0, active: 0, days: [], byWeekday: Array(7).fill(0),
  perHabit: [], categories: [], focus: { done: 0, possible: 0 },
}
const EMPTY_PLANS = {
  accepted: 0, denied: 0, ignored: 0, streak: 0, planned: 0, doneOnDay: 0, done: 0,
  deep: 0, deepHigh: 0, rest: 0, restDone: 0,
}

describe('across devices', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(T0)
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  const setup = () => {
    const t = convexTest(schema, modules)
    return { t, user: t.withIdentity({ subject: 'owner' }) }
  }
  const ended = async (t: ReturnType<typeof convexTest>) => {
    const timer = await t.run((ctx) => ctx.db.query('pomodoros').first())
    await t.mutation(internal.pomodoro.mutations.fire, {
      timerId: timer!._id,
      endsAt: timer!.endsAt!,
    })
    return t.run((ctx) => ctx.db.query('pomodoroSessions').collect())
  }

  it('logs a finished block once, and ignores a run that was replaced', async () => {
    const { t, user } = setup()
    await user.mutation(api.pomodoro.mutations.start, {
      at: T0,
      task: { id: 'local-id', title: 'Essay' },
    })
    const stale = (await t.run((ctx) => ctx.db.query('pomodoros').first()))!
    await user.mutation(api.pomodoro.mutations.pause, { at: T0 + MINUTE })
    await t.mutation(internal.pomodoro.mutations.fire, {
      timerId: stale._id,
      endsAt: stale.endsAt!,
    })
    expect(await t.run((ctx) => ctx.db.query('pomodoroSessions').collect())).toEqual([])
    await user.mutation(api.pomodoro.mutations.resume, { at: T0 + MINUTE })
    const sessions = await ended(t)
    expect(sessions).toHaveLength(1)
    expect(sessions[0]).toMatchObject({ taskId: 'local-id', taskTitle: 'Essay', outcome: 'completed' })
    const current = await user.query(api.pomodoro.queries.current, { today: TODAY })
    expect(current?.timer).toMatchObject({ phase: 'shortBreak', status: 'waiting', cycleCount: 1 })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
  })

  it('keeps a stopped block’s time, but not a false start', async () => {
    const { t, user } = setup()
    await user.mutation(api.pomodoro.mutations.start, { at: T0 })
    vi.setSystemTime(T0 + 30_000)
    await user.mutation(api.pomodoro.mutations.stop, { at: T0 + 30_000 })
    await user.mutation(api.pomodoro.mutations.start, { at: T0 + 30_000 })
    vi.setSystemTime(T0 + 10 * MINUTE)
    await user.mutation(api.pomodoro.mutations.stop, { at: T0 + 10 * MINUTE })
    const sessions = await t.run((ctx) => ctx.db.query('pomodoroSessions').collect())
    expect(sessions).toHaveLength(1)
    expect(sessions[0].outcome).toBe('stoppedEarly')
    await t.finishAllScheduledFunctions(vi.runAllTimers)
  })

  it('keeps a late command from taking time off another device’s run', async () => {
    const { user } = setup()
    await user.mutation(api.pomodoro.mutations.start, { at: T0 })
    vi.setSystemTime(T0 + 20 * MINUTE)
    await user.mutation(api.pomodoro.mutations.pause, { at: T0 + 20 * MINUTE })
    vi.setSystemTime(T0 + 30 * MINUTE)
    // Made at T0 + 5 on a phone that has only now got through.
    await user.mutation(api.pomodoro.mutations.resume, { at: T0 + 5 * MINUTE })
    const data = await user.query(api.pomodoro.queries.current, { today: TODAY })
    expect(data?.timer.endsAt).toBe(T0 + 35 * MINUTE)
  })
  it('still dates a device’s own queued commands in order', async () => {
    const { user } = setup()
    await user.mutation(api.pomodoro.mutations.start, { at: T0 - 5 * MINUTE })
    await user.mutation(api.pomodoro.mutations.pause, { at: T0 - 4 * MINUTE })
    const data = await user.query(api.pomodoro.queries.current, { today: TODAY })
    expect(data?.timer.remainingMs).toBe(24 * MINUTE)
  })
  it('goes by the server’s clock when a device has no sync yet', async () => {
    const { user } = setup()
    await user.mutation(api.pomodoro.mutations.start, {})
    const data = await user.query(api.pomodoro.queries.current, { today: TODAY })
    expect(data?.timer.endsAt).toBe(T0 + 25 * MINUTE)
  })
  const focusOnTask = async (user: ReturnType<typeof setup>['user']) => {
    const write = (id: string, fields: Record<string, unknown>) =>
      user.mutation(api.sync.mutations.write, {
        kind: 'todos',
        id,
        fields,
        writeId: crypto.randomUUID(),
        createdAt: T0,
      })
    await write('task-one', { title: 'Essay', status: 'pending', priority: 'none' })
    await user.mutation(api.pomodoro.mutations.start, {
      at: T0,
      task: { id: 'task-one', title: 'Essay' },
    })
    return () => write('task-one', { status: 'completed' })
  }
  const timerOf = async (user: ReturnType<typeof setup>['user']) =>
    (await user.query(api.pomodoro.queries.current, { today: TODAY }))!.timer
  it('ends the block when its task is finished anywhere, keeping the time', async () => {
    const { t, user } = setup()
    const complete = await focusOnTask(user)
    vi.setSystemTime(T0 + 10 * MINUTE)
    await complete()
    expect((await timerOf(user)).status).toBe('idle')
    const sessions = await t.run((ctx) => ctx.db.query('pomodoroSessions').collect())
    expect(sessions).toHaveLength(1)
    expect(sessions[0].focusedMs).toBe(10 * MINUTE)
  })
  it('logs once when the timer and the sync both report the task done', async () => {
    const { t, user } = setup()
    const complete = await focusOnTask(user)
    vi.setSystemTime(T0 + 10 * MINUTE)
    await user.mutation(api.pomodoro.mutations.endTask, {
      at: T0 + 10 * MINUTE,
      taskId: 'task-one',
    })
    await complete()
    expect(await t.run((ctx) => ctx.db.query('pomodoroSessions').collect())).toHaveLength(1)
  })
  it('won’t focus on a task already finished elsewhere', async () => {
    const { user } = setup()
    const complete = await focusOnTask(user)
    await complete()
    const task = { id: 'task-one', title: 'Essay' }
    await user.mutation(api.pomodoro.mutations.start, { at: T0, task, planDate: TODAY })
    const started = await timerOf(user)
    expect(started.status).toBe('running')
    expect(started.task).toBeUndefined()
    expect(started.planDate).toBeUndefined()
    await user.mutation(api.pomodoro.mutations.assign, { task })
    expect((await timerOf(user)).task).toBeUndefined()
  })
  it('leaves the timer alone when a different task is finished', async () => {
    const { user } = setup()
    await focusOnTask(user)
    await user.mutation(api.pomodoro.mutations.endTask, { taskId: 'other-task' })
    expect((await timerOf(user)).status).toBe('running')
  })
  it('lets a break run on when its task is finished, without the task', async () => {
    const { user } = setup()
    const complete = await focusOnTask(user)
    await user.mutation(api.pomodoro.mutations.skip, { at: T0 })
    await user.mutation(api.pomodoro.mutations.resume, { at: T0 })
    await complete()
    const timer = await timerOf(user)
    expect(timer.phase).toBe('shortBreak')
    expect(timer.status).toBe('running')
    expect(timer.task).toBeUndefined()
  })
  describe('with a device waking up', () => {
    const m = api.pomodoro.mutations
    const rev = async (user: ReturnType<typeof setup>['user']) =>
      (await user.query(api.pomodoro.queries.current, { today: TODAY }))!.rev
    it('leaves every clock alone when it acts on a state that moved on', async () => {
      const { user } = setup()
      await user.mutation(m.start, { at: T0, base: 0, device: 'laptop' })
      const seenByPhone = await rev(user)
      const { endsAt } = await timerOf(user)
      vi.setSystemTime(T0 + 5 * MINUTE)
      await user.mutation(m.pause, { at: T0 + 5 * MINUTE, base: seenByPhone, device: 'laptop' })
      await user.mutation(m.resume, { at: T0 + 5 * MINUTE, base: await rev(user), device: 'laptop' })
      const running = await timerOf(user)
      for (const command of [m.pause, m.skip, m.stop, m.resume, m.start])
        await user.mutation(command, { at: T0 + MINUTE, base: seenByPhone, device: 'phone' })
      expect(await timerOf(user)).toEqual(running)
      expect(running.endsAt).toBe(endsAt)
    })
    it('drops a queued command that the end of the phase overtook', async () => {
      const { t, user } = setup()
      await user.mutation(m.start, { at: T0, base: 0, device: 'laptop' })
      const base = await rev(user)
      vi.setSystemTime(T0 + 25 * MINUTE)
      await ended(t)
      const waiting = await timerOf(user)
      await user.mutation(m.pause, { at: T0 + 24 * MINUTE, base, device: 'phone' })
      expect(await timerOf(user)).toEqual(waiting)
    })
    it('lets it start the next phase it tapped after that phase ended', async () => {
      const { t, user } = setup()
      await user.mutation(m.start, { at: T0, base: 0, device: 'laptop' })
      const base = await rev(user)
      vi.setSystemTime(T0 + 25 * MINUTE)
      await ended(t)
      vi.setSystemTime(T0 + 26 * MINUTE)
      await user.mutation(m.resume, { at: T0 + 26 * MINUTE, base, device: 'phone' })
      expect((await timerOf(user)).endsAt).toBe(T0 + 31 * MINUTE)
    })
    it('still applies a device’s own queue, and anything once it has caught up', async () => {
      const { user } = setup()
      await user.mutation(m.start, { at: T0, base: 0, device: 'phone' })
      await user.mutation(m.pause, { at: T0, base: 0, device: 'phone' })
      expect((await timerOf(user)).status).toBe('paused')
      await user.mutation(m.resume, { at: T0, base: await rev(user), device: 'laptop' })
      expect((await timerOf(user)).status).toBe('running')
    })
    it('still takes commands from builds that don’t say what they saw', async () => {
      const { user } = setup()
      await user.mutation(m.start, { at: T0, base: 0, device: 'laptop' })
      await user.mutation(m.pause, { at: T0 })
      expect((await timerOf(user)).status).toBe('paused')
    })
  })
  it('honours when an offline command was made, within reason', async () => {
    const { user } = setup()
    await user.mutation(api.pomodoro.mutations.start, { at: T0 - 5 * MINUTE })
    const early = await user.query(api.pomodoro.queries.current, { today: TODAY })
    expect(early?.timer.endsAt).toBe(T0 + 20 * MINUTE)
    await user.mutation(api.pomodoro.mutations.start, { at: T0 + 99 * MINUTE })
    const late = await user.query(api.pomodoro.queries.current, { today: TODAY })
    expect(late?.timer.startedAt).toBe(T0)
  })

  it('rejects settings out of range and applies them to a phase not begun', async () => {
    const { user } = setup()
    await expect(
      user.mutation(api.pomodoro.mutations.updateSettings, {
        ...DEFAULT_SETTINGS,
        focusMinutes: 0,
      }),
    ).rejects.toThrow()
    await user.mutation(api.pomodoro.mutations.updateSettings, {
      ...DEFAULT_SETTINGS,
      focusMinutes: 50,
    })
    const current = await user.query(api.pomodoro.queries.current, { today: TODAY })
    expect(current?.timer.durationMs).toBe(50 * MINUTE)
  })

  it('splits the timeline into today and earlier days, a page at a time', async () => {
    const { t, user } = setup()
    await t.run(async (ctx) => {
      for (const [date, outcome] of [
        ['2026-10-24', 'completed'],
        ['2026-10-25', 'completed'],
        [TODAY, 'completed'],
        [TODAY, 'stoppedEarly'],
      ] as const)
        await ctx.db.insert('pomodoroSessions', {
          createdBy: 'owner',
          startedAt: T0,
          date,
          timeZone: 'UTC',
          focusedMs: 25 * MINUTE,
          outcome,
        })
    })
    const today = await user.query(api.pomodoro.queries.today, { today: TODAY })
    expect(today).toMatchObject({ pomos: 1, minutes: 50 })
    const first = await user.query(api.pomodoro.queries.history, {
      before: TODAY,
      paginationOpts: { numItems: 1, cursor: null },
    })
    expect(first.page.map((s) => s.date)).toEqual(['2026-10-25'])
    const second = await user.query(api.pomodoro.queries.history, {
      before: TODAY,
      paginationOpts: { numItems: 1, cursor: first.continueCursor },
    })
    expect(second.page.map((s) => s.date)).toEqual(['2026-10-24'])
  })

  it('shows how many pomodoros the day’s first 3 hours have left', async () => {
    const { t, user } = setup()
    await t.run(async (ctx) => {
      await ctx.db.insert('plans', {
        createdBy: 'owner',
        date: TODAY,
        status: 'accepted',
        generatedAt: T0,
        candidates: [
          { key: 'todo:deep', title: 'Thesis', priority: 'high', createdAt: T0, subtasks: [], todoId: 'deep' },
        ],
        habits: [],
        deep: ['todo:deep'],
        important: [],
        rest: [],
      })
    })
    await user.mutation(api.pomodoro.mutations.start, {
      at: T0,
      task: { id: 'deep', title: 'Thesis' },
      planDate: TODAY,
    })
    await ended(t)
    const { deep } = (await user.query(api.pomodoro.queries.current, { today: TODAY }))!
    expect(deep).toMatchObject({ taskId: 'deep', done: 1, target: 6, left: 5 })
    await t.finishAllScheduledFunctions(vi.runAllTimers)
  })
})
