import { isDecaying } from '@todo/backend/convex/habits/xp'
import { allRecords, isLive, type Replica } from '@todo/backend/convex/sync/replica'

// Derive XP from the live replica so undo, remote writes and deletion are reversible.
export function countCompletedTasks(records: Replica) {
  return allRecords(records).filter(
    (row) => row.kind === 'todos' && row.status === 'completed' && isLive(records, row),
  ).length
}

export const taskXP = 10
export const perLevel = 100

export function taskProgress(completed: number) {
  const total = completed * taskXP
  const level = 1 + Math.floor(total / perLevel)
  return { total, level, xp: total % perLevel }
}

type Habit = {
  goal?: 'build' | 'break'
  frequency: string
  completedToday: boolean
  checkedInThisWeek: boolean
  missedStreak: number
  currentStreak: number
  totalCompletions: number
}

export type Stage = 'bloom' | 'green' | 'sprout' | 'wilt' | 'rot'

export function plantStage(habit: Habit): Stage {
  const { completedToday, missedStreak, currentStreak } = habit
  if (habit.goal === 'break') {
    if (completedToday) return isDecaying({ missedStreak: missedStreak + 1 }) ? 'rot' : 'wilt'
    if (currentStreak > 0) return currentStreak >= 3 ? 'bloom' : 'green'
  } else if (habit.frequency === 'weekly' ? habit.checkedInThisWeek : completedToday) {
    return 'bloom'
  }
  if (isDecaying(habit)) return 'rot'
  if (missedStreak) return 'wilt'
  return habit.totalCompletions ? 'green' : 'sprout'
}
