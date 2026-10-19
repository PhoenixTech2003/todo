import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  getDate,
  getDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
} from 'date-fns'
import { fromZonedTime } from 'date-fns-tz'
import type { Period } from './validators'

const DATE = 'yyyy-MM-dd'
const WEEK = { weekStartsOn: 1 } as const
/** Wraps land at this local time on Mondays and on the 1st; 1 January brings the year's. */
export const WRAP_TIME = '09:00'

/** Plain dates at noon keep DST out of the way. */
const toDate = (date: string) => new Date(`${date}T12:00:00`)
const day = (date: Date) => format(date, DATE)

export type Range = { start: string; end: string }

/** The week (Monday to Sunday), calendar month or year that holds `date`. */
export function periodOf(period: Period, date: string): Range {
  const at = toDate(date)
  if (period === 'week')
    return { start: day(startOfWeek(at, WEEK)), end: day(endOfWeek(at, WEEK)) }
  if (period === 'month')
    return { start: day(startOfMonth(at)), end: day(endOfMonth(at)) }
  return { start: day(startOfYear(at)), end: day(endOfYear(at)) }
}

export function previousOf(period: Period, start: string): Range {
  return periodOf(
    period,
    period === 'week'
      ? day(subDays(toDate(start), 7))
      : day(addMonths(toDate(start), period === 'month' ? -1 : -12)),
  )
}

/** The last week, month or year that has fully ended by `today`. */
export function lastClosed(period: Period, today: string): Range {
  return periodOf(
    period,
    day(subDays(toDate(periodOf(period, today).start), 1)),
  )
}

export const daysOf = ({ start, end }: Range) =>
  eachDayOfInterval({ start: toDate(start), end: toDate(end) }).map(day)

export const nextDate = (date: string) => day(addDays(toDate(date), 1))

/** The period as epoch ms in `timeZone`: from its first midnight to the one after it. */
export const msOf = ({ start, end }: Range, timeZone: string) => ({
  from: fromZonedTime(`${start}T00:00`, timeZone).getTime(),
  to: fromZonedTime(`${nextDate(end)}T00:00`, timeZone).getTime(),
})

/** The next Monday or 1st at `WRAP_TIME` in `timeZone` after `now`. */
export function nextWrapAt(timeZone: string, today: string, now: number) {
  for (let date = today, i = 0; i < 9; date = nextDate(date), i++) {
    const at = toDate(date)
    if (getDay(at) !== 1 && getDate(at) !== 1) continue
    const time = fromZonedTime(`${date}T${WRAP_TIME}`, timeZone).getTime()
    if (time > now) return time
  }
  return now + 24 * 60 * 60_000
}
