import { addDays, differenceInCalendarDays, format, parse } from 'date-fns'
import type { Candidate, Priority } from './validators'

/**
 * How the 3-3-3 plan picks tasks, with nothing left to taste: priority first,
 * then how close the due date is, then whichever task has waited longest.
 * Web, mobile and the server all rank with these functions.
 */

export type Slot = 'deep' | 'important' | 'rest'
export const SLOT_SIZE: Record<Slot, number> = { deep: 1, important: 3, rest: 3 }

/** Due dates within this many days of the planned day rank as near. */
export const NEAR_DAYS = 7

const PRIORITY_RANK: Record<Priority, number> = {
  high: 0,
  medium: 1,
  low: 2,
  none: 3,
}

/** Overdue, due that day, due within a week, due later, no due date. */
export type DueBucket = 0 | 1 | 2 | 3 | 4

export function dueBucket(dueDate: string | undefined, day: string): DueBucket {
  if (!dueDate) return 4
  const days = differenceInCalendarDays(parseDay(dueDate), parseDay(day))
  if (days < 0) return 0
  if (days === 0) return 1
  return days <= NEAR_DAYS ? 2 : 3
}

export function compareCandidates(day: string) {
  return (a: Candidate, b: Candidate) =>
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    dueBucket(a.dueDate, day) - dueBucket(b.dueDate, day) ||
    // Within a bucket, the nearer date first; both are `yyyy-MM-dd`.
    (a.dueDate ?? '').localeCompare(b.dueDate ?? '') ||
    a.createdAt - b.createdAt ||
    a.key.localeCompare(b.key)
}

export function rank(candidates: Array<Candidate>, day: string) {
  return [...candidates].sort(compareCandidates(day))
}

/**
 * Candidates a slot may take, in the order it takes them. Deep work is
 * high priority only; the important block prefers medium and tops up with
 * high, then low, then unprioritised tasks.
 */
export function eligible(ranked: Array<Candidate>, slot: Exclude<Slot, 'rest'>) {
  if (slot === 'deep') return ranked.filter((c) => c.priority === 'high')
  const order: Array<Priority> = ['medium', 'high', 'low', 'none']
  return order.flatMap((priority) =>
    ranked.filter((c) => c.priority === priority),
  )
}

/**
 * Whether `candidate` can join a plan that uses `taken`: not already in it,
 * and not a task whose subtask is in it, nor a subtask whose task is.
 */
export function fitsPlan(
  candidate: Candidate,
  taken: ReadonlySet<string>,
  ranked: Array<Candidate>,
) {
  if (taken.has(candidate.key)) return false
  if (candidate.parent && taken.has(candidate.parent.key)) return false
  return !ranked.some(
    (c) => c.parent?.key === candidate.key && taken.has(c.key),
  )
}

/** The best candidate for a slot that the plan does not use yet. */
export function nextCandidate(
  ranked: Array<Candidate>,
  slot: Exclude<Slot, 'rest'>,
  used: Iterable<string>,
) {
  const taken = new Set(used)
  return eligible(ranked, slot).find((c) => fitsPlan(c, taken, ranked))
}

/** The draft's picks: candidate keys for deep work and the important block. */
export function draftSlots(ranked: Array<Candidate>) {
  const deep: Array<string> = []
  while (deep.length < SLOT_SIZE.deep) {
    const next = nextCandidate(ranked, 'deep', deep)
    if (!next) break
    deep.push(next.key)
  }
  const important: Array<string> = []
  while (important.length < SLOT_SIZE.important) {
    const next = nextCandidate(ranked, 'important', [...deep, ...important])
    if (!next) break
    important.push(next.key)
  }
  return { deep, important }
}

/** The day after `day`, `yyyy-MM-dd`. */
export function nextDay(day: string) {
  return format(addDays(parseDay(day), 1), 'yyyy-MM-dd')
}

function parseDay(day: string) {
  return parse(day, 'yyyy-MM-dd', new Date(2000, 0, 1))
}
