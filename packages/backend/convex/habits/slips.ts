import { addDays, differenceInCalendarDays, format } from 'date-fns'

/**
 * A habit to break is tracked by its slips: a completion row on such a habit
 * means "slipped that day", and every closed day without one is a clean day.
 * Nothing is written for a clean day; it is read from the gaps.
 */

export const MAX_REASON_LENGTH = 120

const DATE_FORMAT = 'yyyy-MM-dd'

function toDate(date: string): Date {
  return new Date(date + 'T12:00:00')
}

/** Trimmed, single-spaced, or null when there is nothing left. */
export function cleanReason(value: string | null | undefined): string | null {
  const reason = (value ?? '').replace(/\s+/g, ' ').trim()
  return reason ? reason.slice(0, MAX_REASON_LENGTH) : null
}

export type CleanRun = {
  /** Closed days since the last slip (or since the habit began). Today is still in play. */
  current: number
  /** The longest gap between slips, current run included. */
  longest: number
}

export function cleanRun({
  createdAt,
  slipDates,
  today,
}: {
  /** `_creationTime` of the habit, in ms. */
  createdAt: number
  slipDates: Array<string>
  today: string
}): CleanRun {
  const first = format(new Date(createdAt), DATE_FORMAT)
  const slips = [...new Set(slipDates)]
    .filter((date) => date >= first && date <= today)
    .sort()
  // Days in [from, to): the clean days between two slips.
  const gap = (from: string, to: string) =>
    Math.max(0, differenceInCalendarDays(toDate(to), toDate(from)))

  let longest = 0
  let start = first
  for (const slip of slips) {
    longest = Math.max(longest, gap(start, slip))
    start = format(addDays(toDate(slip), 1), DATE_FORMAT)
  }
  const current = slips[slips.length - 1] === today ? 0 : gap(start, today)
  return { current, longest: Math.max(longest, current) }
}

export type ReasonTally = {
  /** The spelling used most recently. */
  reason: string
  count: number
  lastUsed: string
}

/**
 * Reasons grouped regardless of case, most used first, then most recent.
 * Slips without a reason are left out.
 */
export function tallyReasons(
  slips: Array<{ reason?: string | null; date: string }>,
): Array<ReasonTally> {
  const byKey = new Map<string, ReasonTally>()
  for (const slip of slips) {
    const reason = cleanReason(slip.reason)
    if (!reason) continue
    const key = reason.toLocaleLowerCase()
    const tally = byKey.get(key)
    if (!tally) byKey.set(key, { reason, count: 1, lastUsed: slip.date })
    else {
      tally.count++
      if (slip.date >= tally.lastUsed) {
        tally.lastUsed = slip.date
        tally.reason = reason
      }
    }
  }
  return [...byKey.values()].sort(
    (a, b) => b.count - a.count || b.lastUsed.localeCompare(a.lastUsed),
  )
}

/** Logged reasons matching what has been typed so far, best first. */
export function searchReasons(
  tallies: Array<ReasonTally>,
  query: string,
): Array<ReasonTally> {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return tallies
  const starts: Array<ReasonTally> = []
  const contains: Array<ReasonTally> = []
  for (const tally of tallies) {
    const hay = tally.reason.toLocaleLowerCase()
    if (hay.startsWith(needle)) starts.push(tally)
    else if (hay.includes(needle)) contains.push(tally)
  }
  return [...starts, ...contains]
}
