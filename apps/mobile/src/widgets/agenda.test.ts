import { describe, expect, it } from 'vitest'
import { agendaProps, signedOutProps } from './agenda'
import { dailyOverview } from '@/lib/daily-overview'
import type { RecordData, Replica } from '@/state/model'

function todo(
  id: string,
  status: RecordData['status'],
  dueDate?: string,
): RecordData {
  return {
    id,
    kind: 'todos',
    title: id,
    status,
    dueDate,
    priority: 'none',
    listId: null,
    createdBy: 'me',
    createdAt: 1,
    updatedAt: 1,
    deleted: false,
    remoteId: '',
    writeId: '',
  }
}

describe('Daily Overview widget', () => {
  it('counts exactly the same day as the Today card, excluding old overdue and deleted tasks', () => {
    const records: Replica = {
      a: todo('a', 'completed', '2026-10-03'),
      b: todo('b', 'pending', '2026-10-03'),
      c: todo('c', 'overdue', '2026-10-03'),
      old: todo('old', 'overdue', '2026-10-02'),
      tomorrow: todo('tomorrow', 'pending', '2026-10-04'),
      undated: todo('undated', 'pending'),
      deleted: { ...todo('deleted', 'completed', '2026-10-03'), deleted: true },
    }
    expect(agendaProps(records, new Date(2026, 9, 3))).toMatchObject({
      total: 3,
      completed: 1,
      remaining: 2,
      percentage: 33,
      headline: 'A little focus.\nA lot of progress.',
      planURL: 'todo:///todo/edit?date=2026-10-03',
    })
    expect(agendaProps(records, new Date(2026, 9, 4))).toMatchObject({
      total: 1,
      completed: 0,
      remaining: 1,
      planURL: 'todo:///todo/edit?date=2026-10-04',
    })
  })
  it('shows a fresh start without implying nonexistent tasks are complete', () => {
    expect(dailyOverview([])).toEqual({
      total: 0,
      completed: 0,
      remaining: 0,
      percentage: 0,
      headline: 'A fresh start.',
    })
  })
  it('celebrates a fully completed day', () => {
    expect(
      dailyOverview([{ status: 'completed' }, { status: 'completed' }]),
    ).toMatchObject({
      percentage: 100,
      remaining: 0,
      headline: 'A day well done.',
    })
  })
  it('clears counts and directs signed-out users to sign in', () => {
    expect(signedOutProps).toMatchObject({
      signedIn: false,
      total: 0,
      completed: 0,
      planURL: 'todo:///sign-in',
    })
  })
})
