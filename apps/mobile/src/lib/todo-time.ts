import { differenceInCalendarDays, format, isValid, parse } from 'date-fns'

/**
 * The gutter's brain.
 *
 * Every listed thing in Todo carries a right-hand column of time, read at a
 * glance: what is due today shows only its time (or "Today" when it has
 * none); anything else shows its day — "Tomorrow", "Fri", "12 Aug" — with
 * its time beside it when it has one. The full date stays available as the
 * entry's title attribute and in the detail sheet.
 */

export type GutterTone = 'late' | 'now' | 'soon' | 'later' | 'none'

export interface GutterTime {
  /** The day it is due, or its time when that day is today. */
  short: string
  /** Its due time, when `short` names a day other than today. */
  time?: string
  /** Full date, for tooltips and screen readers. */
  long: string
  tone: GutterTone
  /** The mark drawn before `short`: a clock for a time, a calendar for a day. */
  icon: 'calendar' | 'clock' | 'none'
}

const EMPTY: GutterTime = {
  short: '—',
  long: 'No due date',
  tone: 'none',
  icon: 'none',
}

function parseDue(dueDate?: string, dueTime?: string): Date | undefined {
  if (!dueDate) return undefined
  const parsed = dueTime
    ? parse(`${dueDate} ${dueTime}`, 'yyyy-MM-dd HH:mm', new Date())
    : parse(dueDate, 'yyyy-MM-dd', new Date())
  return isValid(parsed) ? parsed : undefined
}

/** Days → the shortest honest unit. 6d, 3w, 4mo. */
function magnitude(days: number): string {
  const n = Math.abs(days)
  if (n < 7) return `${n}d`
  if (n < 60) return `${Math.round(n / 7)}w`
  return `${Math.round(n / 30)}mo`
}

/** A day by name when it is close, by date when it is not. */
function dayLabel(due: Date, days: number): string {
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  if (Math.abs(days) < 7) return format(due, 'EEE')
  return due.getFullYear() === new Date().getFullYear()
    ? format(due, 'd MMM')
    : format(due, 'd MMM yyyy')
}

export function gutterTime(
  dueDate?: string,
  dueTime?: string,
  status?: string,
): GutterTime {
  const due = parseDue(dueDate, dueTime)

  if (!due) {
    // A todo can be marked overdue by the server without carrying a date.
    return status === 'overdue'
      ? { short: 'LATE', long: 'Overdue', tone: 'late', icon: 'none' }
      : EMPTY
  }

  const days = differenceInCalendarDays(due, new Date())
  const long = dueTime
    ? `${format(due, 'EEEE d MMMM yyyy')} at ${dueTime}`
    : `${format(due, 'EEEE d MMMM yyyy')}, any time`
  // A day without a time is late only once the day is over.
  const late = days < 0 || (days === 0 && status === 'overdue')

  if (days === 0)
    return dueTime
      ? { short: dueTime, long, tone: late ? 'late' : 'now', icon: 'clock' }
      : { short: 'Today', long, tone: late ? 'late' : 'now', icon: 'calendar' }
  return {
    short: dayLabel(due, days),
    time: dueTime,
    long,
    tone: late ? 'late' : days <= 3 ? 'soon' : 'later',
    icon: 'calendar',
  }
}

/**
 * Ink weight for the gutter. Only the two states that need you today carry
 * colour; everything else is the page's own ink, stepped down by distance.
 */
export const gutterInk: Record<GutterTone, string> = {
  late: 'text-destructive',
  now: 'text-primary',
  soon: 'text-foreground/70',
  later: 'text-muted-foreground',
  none: 'text-muted-foreground/40',
}

/** How long ago a thing was made, for index rows that have no due date. */
export function openedAgo(creationTime: number): GutterTime {
  const days = Math.abs(differenceInCalendarDays(creationTime, new Date()))
  return {
    short: days === 0 ? 'TODAY' : `${magnitude(days)} ago`,
    long: `Opened ${format(creationTime, 'd MMMM yyyy')}`,
    tone: days === 0 ? 'now' : 'later',
    icon: 'none',
  }
}

/**
 * A due date as a tear-off calendar page: a coloured strip naming the day
 * ("Today", "Tmrw", "Fri", "Dec"), the date large beneath it, and the time on
 * its foot. Due today with a time, the page carries only the time.
 */
export interface DueTile {
  band: string
  body: string
  foot?: string
  tone: GutterTone
  long: string
}

export function dueTile(
  dueDate?: string,
  dueTime?: string,
  status?: string,
): DueTile | undefined {
  const due = parseDue(dueDate, dueTime)
  if (!due) return undefined
  const { long, tone } = gutterTime(dueDate, dueTime, status)
  const days = differenceInCalendarDays(due, new Date())
  if (days === 0)
    return { band: 'Today', body: dueTime ?? format(due, 'd'), tone, long }
  const band =
    days === 1
      ? 'Tmrw'
      : Math.abs(days) < 7
        ? format(due, 'EEE')
        : due.getFullYear() === new Date().getFullYear()
          ? format(due, 'MMM')
          : format(due, "MMM ''yy")
  return { band, body: format(due, 'd'), foot: dueTime, tone, long }
}
