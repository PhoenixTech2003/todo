import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { changesFor } from '../sync/changes'
import {
  describeSilence,
  isSilenced,
  previewSilence,
  silenceFor,
} from './silence'
import type { ActionArgs } from '../sync/changes'
import type { Replica } from '../sync/replica'
import type { SilenceLength } from './silence'

// A Friday. The todo below repeats every Monday.
const NOW = new Date('2027-01-01T10:00:00Z')
const weekly = { freq: 'weekly', interval: 1 } as const

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})
afterEach(() => vi.useRealTimers())

function local() {
  const records: Replica = {}
  const act = <T extends keyof ActionArgs>(
    action: T,
    args: ActionArgs[T],
    id = 'new',
  ) => {
    for (const change of changesFor(records, action, args, id, 'UTC'))
      records[change.id] = {
        id: change.id,
        kind: change.kind,
        createdBy: 'owner',
        createdAt: 0,
        updatedAt: 0,
        deleted: false,
        remoteId: '',
        writeId: '',
        ...records[change.id],
        ...change.fields,
      }
  }
  act(
    'createTodo',
    {
      title: 'Bins',
      dueDate: '2027-01-04T09:00',
      recurrence: weekly,
      reminders: [Date.parse('2027-01-04T08:00:00Z')],
    },
    'task',
  )
  const silence = (length: SilenceLength) =>
    act('silenceTodo', { todoId: 'task', length })
  return { records, act, silence }
}

describe('silencing a repeating todo', () => {
  it('returns on the next date of the pattern, reminders and time kept', () => {
    const { records, silence } = local()
    silence({ kind: 'until', date: '2027-01-13' })
    const task = records.task!
    expect(task).toMatchObject({
      dueDate: '2027-01-18',
      dueTime: '09:00',
      recurrenceIndex: 2,
      status: 'pending',
      reminders: [Date.parse('2027-01-18T08:00:00Z')],
      silence: { until: '2027-01-13', dueDate: '2027-01-04', index: 0 },
    })
    expect(isSilenced(task)).toBe(true)
    expect(isSilenced(task, Date.parse('2027-01-12T23:59:00Z'))).toBe(true)
    expect(isSilenced(task, Date.parse('2027-01-13T00:00:00Z'))).toBe(false)
    expect(describeSilence(task.silence!)).toBe('Silenced until Wed 13 Jan')
  })

  it.each([
    [{ kind: 'for', amount: 10, unit: 'days' }, '2027-01-11', '2027-01-11'],
    [{ kind: 'for', amount: 2, unit: 'weeks' }, '2027-01-15', '2027-01-18'],
    [{ kind: 'for', amount: 1, unit: 'months' }, '2027-02-01', '2027-02-01'],
    [{ kind: 'for', amount: 1, unit: 'years' }, '2028-01-01', '2028-01-03'],
    [{ kind: 'times', count: 3 }, '2027-01-25', '2027-01-25'],
  ] as Array<[SilenceLength, string, string]>)(
    'understands %j',
    (length, until, dueDate) => {
      const { records, silence } = local()
      silence(length)
      expect(records.task).toMatchObject({ dueDate, silence: { until } })
    },
  )

  it('counts occurrences from today when it is overdue', () => {
    const { records, act, silence } = local()
    act('moveTodoToDate', { todoId: 'task', dueDate: '2026-12-14' })
    silence({ kind: 'times', count: 1 })
    expect(records.task).toMatchObject({
      status: 'pending',
      dueDate: '2027-01-11',
    })
  })

  it('waits without a date until resumed, then keeps its place', () => {
    const { records, act, silence } = local()
    silence({ kind: 'always' })
    expect(records.task).toMatchObject({ dueDate: null, recurrence: weekly })
    expect(isSilenced(records.task!, Date.parse('2040-01-01'))).toBe(true)
    vi.setSystemTime(new Date('2027-01-20T10:00:00Z'))
    act('resumeTodo', { todoId: 'task' })
    expect(records.task).toMatchObject({
      silence: null,
      dueDate: '2027-01-25',
      dueTime: '09:00',
      recurrenceIndex: 3,
      reminders: [Date.parse('2027-01-25T08:00:00Z')],
    })
  })

  it('resumes early where it stood, however often it was silenced', () => {
    const { records, act, silence } = local()
    const before = { ...records.task! }
    silence({ kind: 'for', amount: 2, unit: 'months' })
    silence({ kind: 'always' })
    silence({ kind: 'until', date: '2027-01-13' })
    expect(records.task!.dueDate).toBe('2027-01-18')
    act('resumeTodo', { todoId: 'task' })
    expect(records.task).toEqual({ ...before, silence: null })
    expect(() => act('resumeTodo', { todoId: 'task' })).toThrow('not silenced')
  })

  it('goes on repeating when it is completed while silenced', () => {
    const { records, act, silence } = local()
    silence({ kind: 'always' })
    act('toggleTodoStatus', { todoId: 'task', status: 'completed' })
    expect(records.task).toMatchObject({ status: 'completed', silence: null })
    expect(records['recurrence:task:1']).toMatchObject({
      dueDate: '2027-01-11',
      status: 'pending',
    })
    expect(records['recurrence:task:1']!.silence).toBeUndefined()
  })

  it('survives an edit, and ends when it is given another day', () => {
    const { records, act, silence } = local()
    silence({ kind: 'always' })
    act('updateTodo', { todoId: 'task', title: 'Bins out' })
    expect(records.task).toMatchObject({
      title: 'Bins out',
      recurrence: weekly,
    })
    expect(isSilenced(records.task!)).toBe(true)
    act('moveTodoToDate', { todoId: 'task', dueDate: '2027-01-06' })
    expect(records.task).toMatchObject({ silence: null, dueDate: '2027-01-06' })
    silence({ kind: 'until', date: '2027-01-13' })
    act('updateTodo', {
      todoId: 'task',
      title: 'Bins',
      dueDate: records.task!.dueDate + 'T10:00',
      recurrence: weekly,
    })
    expect(isSilenced(records.task!)).toBe(true)
  })

  it('refuses what cannot be silenced', () => {
    const { records, act, silence } = local()
    expect(() => silence({ kind: 'until', date: '2027-01-01' })).toThrow(
      'after today',
    )
    expect(() => silence({ kind: 'for', amount: 0, unit: 'days' })).toThrow(
      'whole number',
    )
    expect(() => silence({ kind: 'until', date: '2027-02-31' })).toThrow()
    act('createTodo', { title: 'Once', dueDate: '2027-01-04' }, 'once')
    expect(() =>
      act('silenceTodo', { todoId: 'once', length: { kind: 'always' } }),
    ).toThrow('repeating')
    const ending = { ...records.task!, recurrence: { ...weekly, count: 2 } }
    expect(() =>
      silenceFor(ending, { kind: 'for', amount: 1, unit: 'months' }),
    ).toThrow('stops repeating')
    expect(previewSilence(ending, { kind: 'times', count: 5 }).ok).toBe(false)
    silence({ kind: 'always' })
    expect(() => act('skipTodoOccurrence', { todoId: 'task' })).toThrow()
  })
})
