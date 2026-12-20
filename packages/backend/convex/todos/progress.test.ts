import { expect, test } from 'vitest'
import { countCompletedTasks, taskProgress } from '../../progress'
import type { RecordData, Replica } from '../sync/replica'

test('level progress rolls over every ten completed tasks', () => {
  expect(taskProgress(0)).toEqual({ total: 0, level: 1, xp: 0 })
  expect(taskProgress(9)).toEqual({ total: 90, level: 1, xp: 90 })
  expect(taskProgress(10)).toEqual({ total: 100, level: 2, xp: 0 })
  expect(taskProgress(32)).toEqual({ total: 320, level: 4, xp: 20 })
})

test('only live completed tasks contribute to XP across platforms', () => {
  const task: RecordData = {
    id: 'one',
    kind: 'todos',
    createdBy: 'owner',
    createdAt: 1,
    updatedAt: 1,
    deleted: false,
    remoteId: '',
    writeId: '',
    status: 'completed',
  }
  const records: Replica = {
    one: task,
    two: { ...task, id: 'two', listId: 'list' },
    list: { ...task, id: 'list', kind: 'lists', workspaceId: 'workspace' },
    workspace: { ...task, id: 'workspace', kind: 'workspace' },
    sub: {
      ...task,
      id: 'sub',
      kind: 'subTasks',
      todoId: 'one',
      completed: true,
    },
    gone: { ...task, id: 'gone', deleted: true },
  }
  expect(countCompletedTasks(records)).toBe(2)
  records.workspace!.deleted = true
  expect(countCompletedTasks(records)).toBe(1)
  task.status = 'pending'
  expect(countCompletedTasks(records)).toBe(0)
  task.status = 'completed'
  expect(countCompletedTasks(records)).toBe(1)
})
