import { fromZonedTime } from 'date-fns-tz'

type Due = {
  dueDate?: string | null
  dueTime?: string | null
  timeZone?: string
}

/**
 * The moment an entry falls overdue: a minute after its due time, or — for a
 * day without a time — when the next day begins.
 */
export function dueDeadline(todo: Due): number | undefined {
  if (!todo.dueDate) return undefined
  const zone = todo.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const deadline =
    fromZonedTime(
      `${todo.dueDate}T${todo.dueTime ?? '23:59'}`,
      zone,
    ).getTime() + 60_000
  return Number.isFinite(deadline) ? deadline : undefined
}

export function isPastDue(todo: Due, now = Date.now()) {
  const deadline = dueDeadline(todo)
  return deadline !== undefined && now >= deadline
}
