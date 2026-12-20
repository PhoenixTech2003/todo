import { islandTime } from '../src/time'
import { Texture, Raycaster, Vector3 } from 'three'
import { makePlayer, characters } from '../src/characters'
import { gardenSummary, plots } from '../src/garden'
import { expect, test } from 'bun:test'
import type { RecordData, Replica } from '@todo/backend/convex/sync/replica'
import { countCompletedTasks, taskProgress, plantStage, type Stage } from '../src/progression'
import { landmarks, nearby } from '../src/landmarks'
import { walkable } from '../src/terrain'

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

test('swapping characters preserves position and facing with a single playable character', () => {
  const avatar = makePlayer(new Texture(), 'Fox')
  const { player } = avatar
  player.position.set(0.54, 0, 1.9)
  player.rotation.y = -0.6
  const origin = player.position.clone().add(new Vector3(0, 1, 2))
  const ray = new Raycaster(origin, new Vector3(0, 0, -1))
  for (const kind of characters) {
    avatar.select(kind)
    avatar.update(1, false, 0, 0)
    player.updateMatrixWorld()
    expect(avatar.hit(ray)).toBe(true)
    expect(player.position.toArray()).toEqual([0.54, 0, 1.9])
    expect(player.rotation.y).toBe(-0.6)
    expect(player.children.filter((child) => child.type === 'Group')).toHaveLength(1)
  }
})

test('local time switches the sky and focus activity at the period boundaries', () => {
  for (const [hour, minute, period, daylight] of [
    [4, 59, 'night', false],
    [5, 0, 'morning', true],
    [11, 59, 'morning', true],
    [12, 0, 'afternoon', true],
    [17, 59, 'afternoon', true],
    [18, 0, 'evening', false],
    [19, 59, 'evening', false],
    [20, 0, 'night', false],
    [23, 59, 'night', false],
  ] as const) {
    expect(islandTime(new Date(2026, 11, 20, hour, minute))).toMatchObject({ period, daylight })
  }
})

test('the clock tower moves its hour hand continuously between hours', () => {
  const time = islandTime(new Date(2026, 11, 20, 15, 30))
  expect(time.minuteAngle).toBeCloseTo(Math.PI)
  expect(time.hourAngle).toBeCloseTo((3.5 * Math.PI) / 6)
})

test('every character tips the spout down in front of them when watering', () => {
  const avatar = makePlayer(new Texture(), 'Fox')
  avatar.player.position.set(0, 0, 0)
  avatar.player.rotation.y = 0
  for (const kind of characters) {
    avatar.select(kind)
    avatar.update(1, false, 0, 0, 'water')
    const start = avatar.spout(new Vector3())
    avatar.update(1, false, 0, 0, 'water', 1)
    const end = avatar.spout(new Vector3())
    expect(end.z).toBeGreaterThan(0)
    expect(end.y).toBeLessThan(start.y)
  }
})
