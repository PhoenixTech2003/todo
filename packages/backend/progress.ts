import { allRecords, isLive, type Replica } from './convex/sync/replica'

// Derive XP from the live replica so undo, remote writes and deletion are reversible.
export function countCompletedTasks(records: Replica) {
  return allRecords(records).filter(
    (row) =>
      row.kind === 'todos' &&
      row.status === 'completed' &&
      isLive(records, row),
  ).length
}

export const taskXP = 10
export const perLevel = 100

export function taskProgress(completed: number) {
  const total = completed * taskXP
  const level = 1 + Math.floor(total / perLevel)
  return { total, level, xp: total % perLevel }
}
