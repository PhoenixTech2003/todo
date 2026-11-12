import { describe, expect, it } from 'vitest'
import { draftSlots, dueBucket, nextCandidate, nextDay, rank } from './rank'
import type { Candidate } from './validators'

const day = '2026-10-17'
let created = 0
const task = (key: string, fields: Partial<Candidate> = {}): Candidate => ({
  key,
  title: key,
  priority: 'none',
  createdAt: ++created,
  subtasks: [],
  ...fields,
})

describe('dueBucket', () => {
  it('orders overdue, that day, within a week, later, none', () => {
    expect(dueBucket('2026-10-16', day)).toBe(0)
    expect(dueBucket('2026-10-17', day)).toBe(1)
    expect(dueBucket('2026-10-24', day)).toBe(2)
    expect(dueBucket('2026-10-25', day)).toBe(3)
    expect(dueBucket(undefined, day)).toBe(4)
  })
})

describe('rank', () => {
  it('puts priority before due date', () => {
    const ranked = rank(
      [
        task('low-overdue', { priority: 'low', dueDate: '2026-10-01' }),
        task('high-later', { priority: 'high', dueDate: '2026-12-01' }),
      ],
      day,
    )
    expect(ranked.map((c) => c.key)).toEqual(['high-later', 'low-overdue'])
  })

  it('puts the nearer due date first within a priority, undated last', () => {
    const ranked = rank(
      [
        task('none', { priority: 'medium' }),
        task('later', { priority: 'medium', dueDate: '2026-11-30' }),
        task('soon', { priority: 'medium', dueDate: '2026-10-20' }),
        task('late', { priority: 'medium', dueDate: '2026-10-02' }),
      ],
      day,
    )
    expect(ranked.map((c) => c.key)).toEqual(['late', 'soon', 'later', 'none'])
  })

  it('breaks ties by the task that has waited longest', () => {
    const newer = task('newer', { priority: 'high', createdAt: 20 })
    const older = task('older', { priority: 'high', createdAt: 10 })
    expect(rank([newer, older], day).map((c) => c.key)).toEqual([
      'older',
      'newer',
    ])
  })
})

describe('draftSlots', () => {
  it('gives deep work one high task and tops up the important block', () => {
    const ranked = rank(
      [
        task('h1', { priority: 'high' }),
        task('h2', { priority: 'high' }),
        task('m1', { priority: 'medium' }),
        task('l1', { priority: 'low' }),
        task('n1'),
      ],
      day,
    )
    expect(draftSlots(ranked)).toEqual({
      deep: ['h1'],
      important: ['m1', 'h2', 'l1'],
    })
  })

  it('leaves deep work empty without a high-priority task', () => {
    expect(draftSlots([task('m', { priority: 'medium' })])).toEqual({
      deep: [],
      important: ['m'],
    })
  })
})

describe('nextCandidate', () => {
  it('skips tasks the plan already uses', () => {
    const ranked = rank(
      [task('a', { priority: 'medium' }), task('b', { priority: 'medium' })],
      day,
    )
    expect(nextCandidate(ranked, 'important', ['a'])?.key).toBe('b')
    expect(nextCandidate(ranked, 'deep', [])).toBeUndefined()
  })
})

it('nextDay crosses month ends', () => {
  expect(nextDay('2026-10-31')).toBe('2026-11-01')
})

describe('subtasks in a plan', () => {
  const parent = { key: 'todo:big', title: 'Big' }

  it('never plans a task alongside one of its subtasks', () => {
    const ranked = rank(
      [
        task('sub:first', { priority: 'medium', parent }),
        task('todo:big', { priority: 'medium' }),
        task('sub:second', { priority: 'medium', parent }),
        task('todo:other', { priority: 'medium' }),
      ],
      day,
    )
    const { important } = draftSlots(ranked)
    expect(important).toContain('sub:first')
    expect(important).toContain('sub:second')
    expect(important).not.toContain('todo:big')
  })

  it('skips the subtasks of a task already planned', () => {
    const ranked = rank(
      [
        task('todo:big', { priority: 'high' }),
        task('sub:first', { priority: 'high', parent }),
        task('todo:other', { priority: 'high' }),
      ],
      day,
    )
    expect(draftSlots(ranked).deep).toEqual(['todo:big'])
    expect(nextCandidate(ranked, 'important', ['todo:big'])?.key).toBe(
      'todo:other',
    )
  })
})
