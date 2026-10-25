import { describe, expect, it } from 'vitest'
import { format, subDays } from 'date-fns'
import { cleanReason, cleanRun, searchReasons, tallyReasons } from './slips'
import { XP_PER_COMPLETION, XP_PER_MISSED_UNIT, computeHabitXp } from './xp'

const TODAY = '2026-07-27'
const todayDate = new Date(TODAY + 'T12:00:00')

function daysAgo(n: number): string {
  return format(subDays(todayDate, n), 'yyyy-MM-dd')
}

function msDaysAgo(n: number): number {
  return subDays(todayDate, n).getTime()
}

describe('cleanRun', () => {
  it('counts closed days since the habit began, leaving today in play', () => {
    expect(
      cleanRun({ createdAt: msDaysAgo(5), slipDates: [], today: TODAY }),
    ).toEqual({ current: 5, longest: 5 })
  })

  it('starts at zero on the day the habit is made', () => {
    expect(
      cleanRun({ createdAt: msDaysAgo(0), slipDates: [], today: TODAY }),
    ).toEqual({ current: 0, longest: 0 })
  })

  it('restarts the day after a slip and keeps the longest gap', () => {
    expect(
      cleanRun({
        createdAt: msDaysAgo(10),
        slipDates: [daysAgo(4)],
        today: TODAY,
      }),
    ).toEqual({ current: 3, longest: 6 })
  })

  it('is zero after slipping today', () => {
    expect(
      cleanRun({
        createdAt: msDaysAgo(10),
        slipDates: [daysAgo(0)],
        today: TODAY,
      }),
    ).toEqual({ current: 0, longest: 10 })
  })

  it('ignores slips dated before the habit began', () => {
    expect(
      cleanRun({
        createdAt: msDaysAgo(3),
        slipDates: [daysAgo(9)],
        today: TODAY,
      }).current,
    ).toBe(3)
  })
})

describe('computeHabitXp — break', () => {
  const breakXp = (slips: Array<string>, createdDaysAgo: number) =>
    computeHabitXp({
      frequency: 'daily',
      goal: 'break',
      totalCompletions: slips.length,
      createdAt: msDaysAgo(createdDaysAgo),
      completionDates: slips,
      today: TODAY,
    })

  it('earns XP for every closed clean day', () => {
    const xp = breakXp([], 7)
    expect(xp.earnedXp).toBe(7 * XP_PER_COMPLETION)
    expect(xp.decayXp).toBe(0)
  })

  it('earns nothing on slip days and does not count today', () => {
    const xp = breakXp([daysAgo(2), daysAgo(0)], 7)
    expect(xp.earnedXp).toBe(6 * XP_PER_COMPLETION)
    expect(xp.missedStreak).toBe(0)
  })

  it('drains XP once a run of slips outlasts the grace', () => {
    const xp = breakXp([daysAgo(4), daysAgo(3), daysAgo(2), daysAgo(1)], 20)
    expect(xp.missedStreak).toBe(4)
    expect(xp.decayXp).toBe(2 * XP_PER_MISSED_UNIT)
  })
})

describe('reasons', () => {
  it('cleans whitespace and drops empty reasons', () => {
    expect(cleanReason('  after   work ')).toBe('after work')
    expect(cleanReason('   ')).toBeNull()
    expect(cleanReason(undefined)).toBeNull()
  })

  it('groups reasons regardless of case, most used first', () => {
    const tallies = tallyReasons([
      { reason: 'Stress', date: '2026-07-01' },
      { reason: 'bored', date: '2026-07-02' },
      { reason: 'stress ', date: '2026-07-03' },
      { reason: null, date: '2026-07-04' },
    ])
    expect(tallies).toEqual([
      { reason: 'stress', count: 2, lastUsed: '2026-07-03' },
      { reason: 'bored', count: 1, lastUsed: '2026-07-02' },
    ])
  })

  it('ranks reasons starting with the query before ones containing it', () => {
    const tallies = tallyReasons([
      { reason: 'Work stress', date: '2026-07-01' },
      { reason: 'Work stress', date: '2026-07-02' },
      { reason: 'Stressful call', date: '2026-07-03' },
      { reason: 'Bored', date: '2026-07-04' },
    ])
    expect(searchReasons(tallies, 'STRE').map((t) => t.reason)).toEqual([
      'Stressful call',
      'Work stress',
    ])
    expect(searchReasons(tallies, '')).toHaveLength(3)
  })
})
