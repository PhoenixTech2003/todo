import { useState } from 'react'
import {
  addDays,
  addHours,
  format,
  isSameDay,
  parse,
  startOfDay,
  startOfHour,
} from 'date-fns'
import { Bell, X } from 'lucide-react'
import {
  MAX_REMINDERS,
  reminderChoices,
  reminderOffsets,
  remindersOf,
  resolveReminders,
} from '@todo/backend/convex/notifications/reminderTimes'
import {
  RECURRENCE_PRESETS,
  WEEKDAY_LABEL,
  describeRecurrence,
  sameRecurrence,
} from '@todo/backend/convex/todos/recurrence'
import { DateLeaf, Leaf, MonthSheet, TimeRail } from './date-leaf'
import { AgendaMonthSheet } from './day-agenda'
import { DueMark } from './due-mark'
import type {
  RecurrenceFreq,
  RecurrenceRule,
} from '@todo/backend/convex/todos/recurrence'
import type { ReminderChoice } from '@todo/backend/convex/notifications/reminderTimes'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { gutterTime } from '@/lib/todo-time'
import { dateKey } from '@/lib/calendar-month'
import { cn } from '@/lib/utils'

/**
 * ── Writing an entry ──
 *
 * The fields a todo is composed from, printed in the docket's own language:
 * the left margin carries priority, the right gutter carries time, and both are
 * live while you type. Composing a task and reading one use the same two
 * columns, so the form is a preview of the line it will print.
 *
 * The due date's month opens in a popover beside its chip; the repeat rule
 * unfolds a leaf beneath its band — see `date-leaf.tsx`.
 */

export type Priority = 'high' | 'medium' | 'low' | 'none'

/** Ink for the margin rule. `none` is the bare rule — no priority, no colour. */
export const PRIORITY_SPINE: Record<Priority, string> = {
  high: 'var(--destructive)',
  medium: 'var(--chart-4)',
  low: 'var(--chart-2)',
  none: 'var(--border)',
}

const QUICK_DAYS = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'Next week', days: 7 },
]

export function chipClasses(selected: boolean) {
  return cn(
    'label-meta rounded-sm border px-2 py-1 transition-colors duration-[var(--dur-1)] ease-[var(--ease-standard)]',
    selected
      ? 'border-foreground bg-foreground text-background'
      : 'border-hairline text-muted-foreground hover:border-hairline-strong hover:text-foreground',
  )
}

/** A field band on the slip: its label sits in the same column on every row. */
export function Band({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-hairline px-4 py-2.5">
      <span className="label-meta w-[4.5rem] shrink-0 text-muted-foreground">
        {label}
      </span>
      {children}
    </div>
  )
}

/**
 * The gutter mark this entry will carry once it is filed. Same column, same
 * function, same ink as every printed row.
 */
export function EntryMark({ date, time }: { date?: Date; time?: string }) {
  return (
    <DueMark
      due={date ? gutterTime(format(date, 'yyyy-MM-dd'), time) : gutterTime()}
    />
  )
}

/** The `dueDate` the local actions take: `yyyy-MM-dd`, with `THH:mm` if timed. */
export function dueArgument(date?: Date, time?: string) {
  if (!date) return undefined
  const day = format(date, 'yyyy-MM-dd')
  return time ? `${day}T${time}` : day
}

/** Monday-first, matching the week margin on the calendar sheet. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

const FREQ_UNITS: Array<{ freq: RecurrenceFreq; label: string }> = [
  { freq: 'daily', label: 'Days' },
  { freq: 'weekly', label: 'Weeks' },
  { freq: 'monthly', label: 'Months' },
  { freq: 'yearly', label: 'Years' },
]

/** Seven day toggles, Monday first. `value` holds 0 (Sunday) – 6. */
export function WeekdayChips({
  value,
  onToggle,
}: {
  value: Array<number>
  onToggle: (day: number) => void
}) {
  return (
    <div className="flex gap-1" role="group" aria-label="Days">
      {WEEK_ORDER.map((day) => {
        const selected = value.includes(day)
        return (
          <button
            key={day}
            type="button"
            onClick={() => onToggle(day)}
            aria-pressed={selected}
            aria-label={WEEKDAY_LABEL[day]}
            className={cn(
              'size-6 rounded-sm border font-mono text-[10px] font-semibold transition-colors',
              selected
                ? 'border-foreground bg-foreground text-background'
                : 'border-hairline text-muted-foreground hover:border-hairline-strong hover:text-foreground',
            )}
          >
            {WEEKDAY_LABEL[day].charAt(0)}
          </button>
        )
      })}
    </div>
  )
}

/**
 * When an entry is due and how it comes back. The date is picked in a popover
 * so the slip keeps its size; the repeat rule unfolds beneath its band.
 */
export function WhenBands({
  due,
  onDueChange,
  time,
  onTimeChange,
  recurrence,
  onRecurrenceChange,
  /** Subtasks are due once; repetition belongs to the entry above them. */
  withRepeat = true,
}: {
  /** The day it is due; its hours are not read. */
  due?: Date
  onDueChange: (date?: Date) => void
  /** `HH:mm`, or undefined when it is due any time that day. */
  time?: string
  onTimeChange: (time?: string) => void
  recurrence?: RecurrenceRule
  onRecurrenceChange: (rule?: RecurrenceRule) => void
  withRepeat?: boolean
}) {
  const [openLeaf, setOpenLeaf] = useState<'repeat' | null>(null)
  const [picking, setPicking] = useState(false)

  const dayFromNow = (days: number) => addDays(startOfDay(new Date()), days)

  const selectDay = (day: Date) => onDueChange(startOfDay(day))

  const clearDue = () => {
    onDueChange(undefined)
    onTimeChange(undefined)
    // A rule with nothing to repeat from is no rule at all.
    onRecurrenceChange(undefined)
    setOpenLeaf(null)
    setPicking(false)
  }

  const matchedQuick = due
    ? QUICK_DAYS.find((quick) => isSameDay(due, dayFromNow(quick.days)))
    : undefined

  const matchedPreset = recurrence
    ? RECURRENCE_PRESETS.find((preset) =>
        sameRecurrence(preset.rule, recurrence),
      )
    : undefined
  const isCustomRule = Boolean(recurrence) && !matchedPreset
  const rule: RecurrenceRule = recurrence ?? { freq: 'weekly', interval: 1 }
  const endsOn =
    rule.until !== undefined
      ? 'on'
      : rule.count !== undefined
        ? 'after'
        : 'never'

  const patchRule = (next: Partial<RecurrenceRule>) =>
    onRecurrenceChange({ ...rule, ...next })

  const toggleWeekday = (day: number) => {
    const current = rule.weekdays ?? []
    const next = current.includes(day)
      ? current.filter((d) => d !== day)
      : [...current, day]
    patchRule({
      weekdays: next.length > 0 ? next.sort((a, b) => a - b) : undefined,
    })
  }

  const setEnds = (kind: 'never' | 'on' | 'after') => {
    if (kind === 'never') patchRule({ until: undefined, count: undefined })
    if (kind === 'on')
      patchRule({
        until: dateKey(addDays(startOfDay(new Date()), 30)),
        count: undefined,
      })
    if (kind === 'after') patchRule({ count: 10, until: undefined })
  }

  return (
    <>
      <Band label="Due">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {QUICK_DAYS.map((quick) => (
            <button
              key={quick.label}
              type="button"
              onClick={() => selectDay(dayFromNow(quick.days))}
              className={chipClasses(matchedQuick?.label === quick.label)}
            >
              {quick.label}
            </button>
          ))}

          <Popover open={picking} onOpenChange={setPicking}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className={cn(
                  chipClasses(picking || (Boolean(due) && !matchedQuick)),
                  due && 'tabular-nums',
                )}
              >
                {due
                  ? `${format(due, 'd MMM')}${time ? ` ${time}` : ''}`
                  : 'Pick a date'}
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              collisionPadding={12}
              className="w-[min(42rem,calc(100vw-2rem))] overflow-hidden p-0"
            >
              <AgendaMonthSheet selected={due} onSelect={selectDay} />
              <TimeRail
                value={time ?? ''}
                onChange={(next) => {
                  if (!due) selectDay(new Date())
                  onTimeChange(next)
                }}
                onClear={() => onTimeChange(undefined)}
              />
              <div className="flex items-center justify-end gap-2 border-t border-hairline px-3 py-2">
                {due && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearDue}
                  >
                    Clear
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setPicking(false)}
                >
                  Done
                </Button>
              </div>
            </PopoverContent>
          </Popover>

          {due && (
            <button
              type="button"
              onClick={clearDue}
              aria-label="Clear due date"
              className="rounded-sm p-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </Band>

      {withRepeat && (
        <>
          <Band label="Repeat">
            {due ? (
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onRecurrenceChange(undefined)
                    setOpenLeaf(null)
                  }}
                  className={chipClasses(!recurrence)}
                >
                  Never
                </button>

                {RECURRENCE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onRecurrenceChange(preset.rule)
                      setOpenLeaf(null)
                    }}
                    className={chipClasses(
                      matchedPreset?.label === preset.label,
                    )}
                  >
                    {preset.label}
                  </button>
                ))}

                <button
                  type="button"
                  aria-expanded={openLeaf === 'repeat'}
                  onClick={() => {
                    if (!recurrence) onRecurrenceChange(rule)
                    setOpenLeaf((current) =>
                      current === 'repeat' ? null : 'repeat',
                    )
                  }}
                  className={chipClasses(openLeaf === 'repeat' || isCustomRule)}
                >
                  {isCustomRule ? describeRecurrence(rule) : 'Custom'}
                </button>
              </div>
            ) : (
              <span className="font-mono text-[11px] text-muted-foreground/60">
                Give it a due date to repeat from
              </span>
            )}
          </Band>

          <Leaf open={openLeaf === 'repeat' && Boolean(due)}>
            <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <span className="label-meta w-12 shrink-0 text-muted-foreground">
                Every
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={rule.interval}
                onChange={(e) =>
                  patchRule({
                    interval: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                aria-label="Interval"
                className="h-7 w-12 rounded-sm border border-hairline bg-card px-1.5 text-center font-mono text-sm tabular-nums"
              />
              <div className="flex flex-wrap gap-1">
                {FREQ_UNITS.map((unit) => (
                  <button
                    key={unit.freq}
                    type="button"
                    onClick={() =>
                      patchRule({
                        freq: unit.freq,
                        weekdays:
                          unit.freq === 'weekly' ? rule.weekdays : undefined,
                      })
                    }
                    className={chipClasses(rule.freq === unit.freq)}
                  >
                    {unit.label}
                  </button>
                ))}
              </div>
            </div>

            {rule.freq === 'weekly' && (
              <div className="flex items-center gap-2 border-t border-hairline px-3 py-2.5">
                <span className="label-meta w-12 shrink-0 text-muted-foreground">
                  On
                </span>
                <WeekdayChips
                  value={rule.weekdays ?? []}
                  onToggle={toggleWeekday}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-hairline px-3 py-2.5">
              <span className="label-meta w-12 shrink-0 text-muted-foreground">
                Ends
              </span>
              <button
                type="button"
                onClick={() => setEnds('never')}
                className={chipClasses(endsOn === 'never')}
              >
                Never
              </button>
              <button
                type="button"
                onClick={() => setEnds('on')}
                className={chipClasses(endsOn === 'on')}
              >
                On date
              </button>
              <button
                type="button"
                onClick={() => setEnds('after')}
                className={chipClasses(endsOn === 'after')}
              >
                After
              </button>

              {endsOn === 'after' && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={rule.count ?? 10}
                    onChange={(e) =>
                      patchRule({
                        count: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    aria-label="Number of times"
                    className="h-7 w-14 rounded-sm border border-hairline bg-card px-1.5 text-center font-mono text-sm tabular-nums"
                  />
                  <span className="label-meta text-muted-foreground">
                    times
                  </span>
                </div>
              )}
            </div>

            {/* The same month sheet, so "until" is chosen the way every date is. */}
            {endsOn === 'on' && (
              <div className="border-t border-hairline">
                <MonthSheet
                  selected={
                    rule.until
                      ? parse(rule.until, 'yyyy-MM-dd', new Date())
                      : undefined
                  }
                  onSelect={(day) => patchRule({ until: dateKey(day) })}
                />
              </div>
            )}
          </Leaf>
        </>
      )}
    </>
  )
}

/**
 * Priority, chosen in the margin. Each option is the stroke it will print, so
 * you pick the spine rather than a word describing it.
 */
export function PriorityMargin({
  value,
  onChange,
  name = 'priority',
}: {
  value: Priority
  onChange: (priority: Priority) => void
  name?: string
}) {
  const options: Array<{ value: Priority; label: string }> = [
    { value: 'none', label: 'None' },
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Med' },
    { value: 'high', label: 'High' },
  ]

  return (
    <div className="flex flex-wrap items-center gap-1">
      {options.map((option) => {
        const selected = value === option.value
        return (
          // `relative` keeps the hidden radio inside its label: loose, it sat
          // at its unscrolled spot and focusing it scrolled the dialog.
          <label
            key={option.value}
            className={cn(
              'relative flex cursor-pointer items-center gap-1.5 rounded-sm border px-2 py-1 transition-colors duration-[var(--dur-1)] ease-[var(--ease-standard)]',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring',
              selected
                ? 'border-hairline-strong bg-surface-sunken text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={selected}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span
              aria-hidden
              className="h-3.5 w-[3px] rounded-[1px] transition-opacity"
              style={{
                background: PRIORITY_SPINE[option.value],
                opacity: selected ? 1 : 0.45,
              }}
            />
            <span className="label-meta">{option.label}</span>
          </label>
        )
      })}
    </div>
  )
}

/** The reminders to save for a form's choices and due date. */
export function remindersFor(
  choices: Array<ReminderChoice>,
  due?: Date,
  time?: string,
) {
  return resolveReminders(
    choices,
    due ? format(due, 'yyyy-MM-dd') : null,
    due ? (time ?? null) : null,
  )
}

/** The form choices for an entry's saved reminders. */
export function reminderChoicesFor(entry: {
  reminders?: Array<number>
  reminderAt?: number
  dueDate?: string
  dueTime?: string
}) {
  return reminderChoices(remindersOf(entry), entry.dueDate, entry.dueTime)
}

/**
 * Push reminders for the entry being written, delivered to the mobile app —
 * as many as wanted. Relative choices toggle and follow the due date as it
 * changes on the slip; a picked moment is fixed, and chosen on the same month
 * sheet and time rail as the due date.
 */
export function ReminderBand({
  due,
  time,
  value,
  onChange,
}: {
  due?: Date
  /** The due time, if it has one. */
  time?: string
  value: Array<ReminderChoice>
  onChange: (choices: Array<ReminderChoice>) => void
}) {
  /** The fixed reminder open on the leaf, by its place in `value`. */
  const [picking, setPicking] = useState<number | null>(null)
  const offsets = due ? reminderOffsets(time) : []
  const moments = remindersFor(value, due, time)
  const full = value.length >= MAX_REMINDERS
  const open = picking !== null ? value[picking] : undefined
  const fixed = open && 'at' in open ? new Date(open.at) : null

  const hasOffset = (offset: number) =>
    value.some((choice) => 'offset' in choice && choice.offset === offset)
  const toggle = (offset: number) => {
    setPicking(null)
    onChange(
      hasOffset(offset)
        ? value.filter((c) => !('offset' in c && c.offset === offset))
        : [...value, { offset }],
    )
  }
  const remove = (index: number) => {
    setPicking(null)
    onChange(value.filter((_, i) => i !== index))
  }

  return (
    <>
      <Band label="Remind">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <button
            type="button"
            className={chipClasses(!value.length)}
            onClick={() => {
              setPicking(null)
              onChange([])
            }}
          >
            Off
          </button>
          {offsets.map(({ label, offset }) => (
            <button
              key={offset}
              type="button"
              aria-pressed={hasOffset(offset)}
              disabled={!hasOffset(offset) && full}
              className={chipClasses(hasOffset(offset))}
              onClick={() => toggle(offset)}
            >
              {label}
            </button>
          ))}
          {value.map((choice, index) =>
            'at' in choice ? (
              <span
                key={index}
                className={cn(
                  chipClasses(true),
                  'inline-flex items-center gap-1 tabular-nums',
                )}
              >
                <button
                  type="button"
                  aria-expanded={picking === index}
                  onClick={() =>
                    setPicking((current) => (current === index ? null : index))
                  }
                >
                  {format(choice.at, 'd MMM HH:mm')}
                </button>
                <button
                  type="button"
                  aria-label={`Remove the reminder at ${format(choice.at, 'd MMM HH:mm')}`}
                  onClick={() => remove(index)}
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            ) : null,
          )}
          <button
            type="button"
            disabled={full}
            className={chipClasses(false)}
            onClick={() => {
              const last = moments[moments.length - 1] as number | undefined
              onChange([
                ...value,
                {
                  at: last
                    ? last + 3_600_000
                    : addHours(startOfHour(new Date()), 1).getTime(),
                },
              ])
              setPicking(value.length)
            }}
          >
            Add a time
          </button>
        </div>
        {moments.map((at) => {
          const passed = at <= Date.now()
          return (
            <p
              key={at}
              className={cn(
                'flex w-full items-center gap-1.5 pl-[5.25rem] text-[11px]',
                passed ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              <Bell className="size-3" aria-hidden />
              {passed
                ? `${format(at, "EEE d MMM 'at' HH:mm")} has passed — pick a later one.`
                : `Push to the mobile app · ${format(at, "EEE d MMM 'at' HH:mm")}`}
            </p>
          )
        })}
      </Band>

      <Leaf open={!!fixed}>
        <DateLeaf
          value={fixed ?? undefined}
          onChange={(date) =>
            onChange(
              value.map((choice, i) =>
                i === picking ? { at: date.getTime() } : choice,
              ),
            )
          }
        />
      </Leaf>
    </>
  )
}
