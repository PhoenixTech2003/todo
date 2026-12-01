import type { Priority } from '../planner/validators'
import type { TimerState } from '../pomodoro/timer'

type Rated = { _id: string; favourite: boolean; priority: Priority }

/** How much more often a quote comes up than one without a priority. */
export const QUOTE_WEIGHT: Record<Priority, number> = {
  high: 4,
  medium: 3,
  low: 2,
  none: 1,
}

const RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 }

/** Favourites first, then by priority, newest first. */
export const byStanding = (
  a: Rated & { _creationTime: number },
  b: Rated & { _creationTime: number },
) =>
  Number(b.favourite) - Number(a.favourite) ||
  RANK[a.priority] - RANK[b.priority] ||
  b._creationTime - a._creationTime

/** A number in [0, 1) from a seed: the same on every device. */
function unit(seed: number) {
  let t = (Math.floor(seed) + 0x6d2b79f5) | 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/**
 * The quote for one break, at random but weighted by priority. Every device
 * shares the seed, so they all show the same quote.
 */
export function pickQuote<Q extends Rated>(
  quotes: Array<Q>,
  seed: number,
  favouritesOnly: boolean,
): Q | undefined {
  const pool = quotes
    .filter((q) => !favouritesOnly || q.favourite)
    .sort((a, b) => (a._id < b._id ? -1 : 1))
  let left =
    unit(seed) * pool.reduce((sum, q) => sum + QUOTE_WEIGHT[q.priority], 0)
  for (const quote of pool) {
    left -= QUOTE_WEIGHT[quote.priority]
    if (left < 0) return quote
  }
  return pool[pool.length - 1]
}

/** What tells one break from the next; none while focusing or idle. */
export const breakSeed = (
  timer: Pick<TimerState, 'phase' | 'status' | 'focusEndedAt' | 'startedAt'>,
) =>
  timer.phase === 'focus' || timer.status === 'idle'
    ? undefined
    : (timer.focusEndedAt ?? timer.startedAt ?? 0)
