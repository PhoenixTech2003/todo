import { Texture, Raycaster, Vector3 } from 'three'
import { makeCast, characters } from '../src/renderer/island/characters'
import { gardenSummary, plantStage, plots, type Stage } from '../src/renderer/island/garden'
import { expect, test } from 'bun:test'
import type { RecordData, Replica } from '@todo/backend/convex/sync/replica'
import { countCompletedTasks, taskProgress } from '../src/renderer/island/task-progress'
import { landmarks, nearby } from '../src/renderer/island/landmarks'
import { walkable } from '../src/renderer/island/terrain'

test('level progress rolls over every ten completed tasks', () => {
  expect(taskProgress(0)).toEqual({ total: 0, level: 1, xp: 0 })
  expect(taskProgress(9)).toEqual({ total: 90, level: 1, xp: 90 })
  expect(taskProgress(10)).toEqual({ total: 100, level: 2, xp: 0 })
  expect(taskProgress(32)).toEqual({ total: 320, level: 4, xp: 20 })
})

test('only live completed tasks contribute to XP in either view', () => {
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
    sub: { ...task, id: 'sub', kind: 'subTasks', todoId: 'one', completed: true },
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

test('the player can reach the interaction range of every landmark from spawn', () => {
  const queue = [[-0.22, 2.28]]
  const visited = new Set<string>()
  const places = new Set<string>()
  for (const [x, z] of queue) {
    const cell = Math.round(x * 5) + ',' + Math.round(z * 5)
    if (visited.has(cell) || !walkable(x, z)) continue
    visited.add(cell)
    const place = nearby(x, z)
    if (place) places.add(place.name)
    queue.push([x + 0.2, z], [x - 0.2, z], [x, z + 0.2], [x, z - 0.2])
  }
  expect(places).toEqual(new Set(landmarks.map((place) => place.name)))
})

const fresh = {
  frequency: 'daily',
  completedToday: false,
  checkedInThisWeek: false,
  missedStreak: 0,
  currentStreak: 0,
  totalCompletions: 0,
}

test('build habits wilt after a miss, decay beyond grace and revive with a check-in', () => {
  expect(plantStage(fresh)).toBe('sprout')
  expect(plantStage({ ...fresh, missedStreak: 1 })).toBe('wilt')
  const missed = { ...fresh, missedStreak: 3 }
  expect(plantStage(missed)).toBe('rot')
  expect(plantStage({ ...missed, completedToday: true })).toBe('bloom')
  expect(plantStage({ ...missed, frequency: 'weekly', checkedInThisWeek: true })).toBe('bloom')
  expect(plantStage({ ...missed, checkedInThisWeek: true })).toBe('rot')
})

test('slips wilt a break habit and clean days bring greenery back', () => {
  const breaking = { ...fresh, goal: 'break' as const }
  expect(plantStage({ ...breaking, completedToday: true })).toBe('wilt')
  expect(plantStage({ ...breaking, missedStreak: 2, completedToday: true })).toBe('rot')
  expect(plantStage({ ...breaking, currentStreak: 1 })).toBe('green')
  expect(plantStage({ ...breaking, currentStreak: 3 })).toBe('bloom')
})

test('the garden represents mixed habits even when there are more habits than plants', () => {
  expect(plots([])).toEqual(Array(15).fill('sprout'))
  const stages: Stage[] = [...Array(29).fill('bloom'), 'rot']
  expect(plots(stages)).toContain('rot')
  expect(gardenSummary(stages)).toBe('29 in bloom · 1 decaying')
})

test('swapping characters keeps position and facing, with the other three available at home', () => {
  const cast = makeCast(new Texture(), 'Fox')
  const { player, group } = cast
  player.position.set(0.54, 0, 1.9)
  player.rotation.y = -0.6
  const origin = player.position.clone().add(new Vector3(0, 1, 2))
  const ray = new Raycaster(origin, new Vector3(0, 0, -1))
  for (const kind of characters) {
    cast.select(kind)
    cast.update(1, false, 0, 0, false)
    group.updateMatrixWorld()
    expect(cast.hit(ray)).toBe(kind)
    expect(player.position.toArray()).toEqual([0.54, 0, 1.9])
    expect(player.rotation.y).toBe(-0.6)
    expect(group.children.filter((child) => child.visible)).toHaveLength(4)
    cast.update(2, false, 0, 0, true)
    expect(group.children.filter((child) => child.visible)).toEqual([player])
  }
})
