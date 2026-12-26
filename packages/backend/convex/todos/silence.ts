import { v } from 'convex/values'
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  format,
  isValid,
  parse,
} from 'date-fns'
import { formatInTimeZone } from 'date-fns-tz'
import { nextOccurrenceDate, skippedOccurrence } from './recurrence'
import type { Infer } from 'convex/values'
import type { RecurrenceRule } from './recurrence'

/**
 * ── Silence ──
 *
 * A repeating todo can be silenced for a while: it waits on the first date of
 * its pattern once the silence is over, so until then it is not due, cannot
 * fall overdue and sends no reminders. Nothing has to run to wake it; the
 * silence is over once its `until` day begins.
 *
 * Pure on purpose, like `recurrence.ts`: the server and every form agree.
 */

export const silenceValidator = v.object({
  /** The day it is over, `yyyy-MM-dd`; left out, it lasts until resumed. */
  until: v.optional(v.string()),
  /** Where the series stood when it was silenced, to resume it early from. */
  dueDate: v.string(),
  index: v.number(),
})
export type Silence = Infer<typeof silenceValidator>

/** How long to silence for, as the forms and agents ask for it. */
export const silenceLengthValidator = v.union(
  v.object({ kind: v.literal('until'), date: v.string() }),
  v.object({
    kind: v.literal('for'),
    amount: v.number(),
    unit: v.union(
      v.literal('days'),
      v.literal('weeks'),
      v.literal('months'),
      v.literal('years'),
    ),
  }),
  /** The next so many times it would have been due. */
  v.object({ kind: v.literal('times'), count: v.number() }),
  v.object({ kind: v.literal('always') }),
)
export type SilenceLength = Infer<typeof silenceLengthValidator>
export type SilenceUnit = Extract<SilenceLength, { kind: 'for' }>['unit']

/** The lengths worth a single tap. */
export const SILENCE_PRESETS: Array<{ label: string; length: SilenceLength }> =
  [
    { label: '1 week', length: { kind: 'for', amount: 1, unit: 'weeks' } },
    { label: '2 weeks', length: { kind: 'for', amount: 2, unit: 'weeks' } },
    { label: '1 month', length: { kind: 'for', amount: 1, unit: 'months' } },
    { label: '3 months', length: { kind: 'for', amount: 3, unit: 'months' } },
  ]

export const SILENCE_UNITS: Array<{ unit: SilenceUnit; label: string }> = [
  { unit: 'days', label: 'Days' },
  { unit: 'weeks', label: 'Weeks' },
  { unit: 'months', label: 'Months' },
  { unit: 'years', label: 'Years' },
]

const MAX_AMOUNT = 999
const ADD = {
  days: addDays,
  weeks: addWeeks,
  months: addMonths,
  years: addYears,
}

type Silenceable = {
  status?: string | null
  dueDate?: string | null
  recurrence?: RecurrenceRule | null
  recurrenceIndex?: number | null
  timeZone?: string | null
  silence?: Silence | null
}

const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** The todo's own calendar day, which its silence is counted in. */
export function silenceToday(
  todo: Silenceable,
  now = Date.now(),
  zone = localZone(),
) {
  return formatInTimeZone(now, todo.timeZone ?? zone, 'yyyy-MM-dd')
}

export function isSilenced(
  todo: Silenceable,
  now = Date.now(),
): todo is Silenceable & { silence: Silence } {
  if (!todo.silence || !todo.recurrence || todo.status === 'completed')
    return false
  return !todo.silence.until || todo.silence.until > silenceToday(todo, now)
}

/** The first date of the series on or after `day`, from where it stands. */
function occurrenceFrom(
  rule: RecurrenceRule,
  at: { dueDate: string; index: number },
  day: string,
) {
  return at.dueDate >= day
    ? at
    : skippedOccurrence(rule, at.dueDate, at.index, day, true)
}

/** Where the series stands, looking past a silence still in force. */
function position(todo: Silenceable, now: number) {
  if (isSilenced(todo, now))
    return { dueDate: todo.silence.dueDate, index: todo.silence.index }
  return todo.dueDate
    ? { dueDate: todo.dueDate, index: todo.recurrenceIndex ?? 0 }
    : null
}

/** The day the silence is over, or undefined when it has no end. */
function endOf(
  rule: RecurrenceRule,
  at: { dueDate: string; index: number },
  length: SilenceLength,
  today: string,
): string | undefined {
  if (length.kind === 'always') return undefined
  if (length.kind === 'until') {
    const day = parse(length.date, 'yyyy-MM-dd', new Date())
    if (!/^\d{4}-\d{2}-\d{2}$/.test(length.date) || !isValid(day))
      throw new Error('Pick a day to silence it until')
    if (length.date <= today) throw new Error('Pick a day after today')
    return length.date
  }
  const amount = length.kind === 'for' ? length.amount : length.count
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX_AMOUNT)
    throw new Error(`Enter a whole number from 1 to ${MAX_AMOUNT}`)
  if (length.kind === 'for')
    return format(
      ADD[length.unit](parse(today, 'yyyy-MM-dd', new Date()), amount),
      'yyyy-MM-dd',
    )
  let next = occurrenceFrom(rule, at, today)
  for (let i = 0; next && i < amount; i++) {
    const dueDate = nextOccurrenceDate(rule, next.dueDate, next.index)
    next = dueDate ? { dueDate, index: next.index + 1 } : null
  }
  if (!next) throw new Error('This task stops repeating before then')
  return next.dueDate
}

/**
 * What silencing a todo changes: the silence itself, and the occurrence it
 * waits on. Silencing it again counts from where it first stood. Throws a
 * readable message when it cannot be silenced for that long.
 */
export function silenceFor(
  todo: Silenceable,
  length: SilenceLength,
  now = Date.now(),
  zone?: string,
): { silence: Silence; dueDate: string | null; index: number } {
  const at = position(todo, now)
  if (!todo.recurrence || !at || todo.status === 'completed')
    throw new Error('Only an open repeating todo can be silenced')
  const until = endOf(
    todo.recurrence,
    at,
    length,
    silenceToday(todo, now, zone),
  )
  if (!until) return { silence: at, dueDate: null, index: at.index }
  const next = occurrenceFrom(todo.recurrence, at, until)
  if (!next) throw new Error('This task stops repeating before then')
  return { silence: { ...at, until }, ...next }
}

/**
 * Where a silenced todo lands when it is resumed now: its first date from
 * today on. A series that ran out meanwhile comes back on its last known date.
 */
export function resumed(todo: Silenceable, now = Date.now(), zone?: string) {
  const at = position(todo, now)
  if (!todo.recurrence || !at) return null
  return (
    occurrenceFrom(todo.recurrence, at, silenceToday(todo, now, zone)) ?? at
  )
}

function dayLabel(day: string, now: number) {
  const date = parse(day, 'yyyy-MM-dd', new Date())
  const sameYear = date.getFullYear() === new Date(now).getFullYear()
  return format(date, sameYear ? 'EEE d MMM' : 'EEE d MMM yyyy')
}

/** "Silenced until Wed 14 Jan". */
export function describeSilence(silence: Silence, now = Date.now()) {
  return silence.until
    ? `Silenced until ${dayLabel(silence.until, now)}`
    : 'Silenced until you resume it'
}

/** What a form promises before it is saved, or why it cannot be. */
export function previewSilence(
  todo: Silenceable,
  length: SilenceLength,
  now = Date.now(),
): { ok: boolean; text: string } {
  try {
    const { silence, dueDate } = silenceFor(todo, length, now)
    return {
      ok: true,
      text: dueDate
        ? `${describeSilence(silence, now)}. Next due ${dayLabel(dueDate, now)}.`
        : 'Silenced until you resume it.',
    }
  } catch (error) {
    return { ok: false, text: (error as Error).message }
  }
}
