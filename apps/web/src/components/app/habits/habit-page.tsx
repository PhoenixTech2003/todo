import { useMemo } from 'react'
import { useRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { motion } from 'motion/react'
import {
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfWeek,
  format,
  startOfWeek,
  subDays,
} from 'date-fns'
import { Trash2, TrendingDown } from 'lucide-react'
import {
  DECAY_GRACE_UNITS,
  XP_PER_COMPLETION,
  isDecaying,
} from '@todo/backend/convex/habits/xp'
import { CATEGORY_META } from './habit-helpers'
import { TallyWall, tallySizeFor } from './tally'
import type { HabitWithStatus } from '@/types/global'
import { HabitReminderEditor } from '@/components/app/reminders/habit-reminder-editor'
import { BackButton } from '@/components/app/back-button'
import { useLocalMutation, useLocalQuery, useNow } from '@/state/hooks'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

const CELL = 9
const GAP = 2

const stagger = (i: number) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: {
    duration: 0.28,
    delay: i * 0.05,
    ease: [0.22, 1, 0.36, 1] as const,
  },
})

/** A habit's own page, like a todo's: everything about it in one place. */
export function HabitPage({ habitId }: { habitId: string }) {
  const today = format(useNow(), 'yyyy-MM-dd')
  const habit = useLocalQuery('getHabitsWithStatus', { today }).find(
    (h) => h._id === habitId,
  )
  if (!habit)
    return (
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <BackButton />
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            This habit is gone
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            It may have been removed, or it has not reached this device yet.
          </p>
        </div>
      </div>
    )
  return <LoadedHabit habit={habit} today={today} />
}

/**
 * One habit's own record, kept in the same hand as the habits page: its run
 * as a wall of marks, its figures ruled like a statement, its history
 * printed in ink.
 */
function LoadedHabit({
  habit,
  today,
}: {
  habit: HabitWithStatus
  today: string
}) {
  const router = useRouter()
  const meta = CATEGORY_META[habit.category]
  const Icon = meta.icon
  const breaking = habit.goal === 'break'

  const stripStart = format(subDays(new Date(`${today}T00:00`), 83), 'yyyy-MM-dd')

  const completions = useLocalQuery('getHabitCompletions', {
    habitId: habit._id,
    startDate: stripStart,
    endDate: today,
  })

  // Every slip it has, not just the last twelve weeks.
  const slips = useLocalQuery(
    'getSlips',
    breaking ? { habitId: habit._id, startDate: '', endDate: today } : 'skip',
  )

  const deleteHabit = useLocalMutation('deleteHabit')
  const setFocus = useLocalMutation('setHabitFocus')

  const daysActive = Math.max(
    1,
    Math.floor((Date.now() - habit._creationTime) / (1000 * 60 * 60 * 24)),
  )
  const expectedCompletions =
    habit.frequency === 'weekly'
      ? Math.max(1, Math.ceil(daysActive / 7))
      : daysActive
  // A habit to break earns its XP one clean closed day at a time.
  const closedDays = differenceInCalendarDays(
    new Date(`${today}T12:00:00`),
    new Date(habit._creationTime),
  )
  const completionRate = breaking
    ? closedDays > 0
      ? Math.round((habit.earnedXp / XP_PER_COMPLETION / closedDays) * 100)
      : 100
    : Math.min(
        100,
        Math.round((habit.totalCompletions / expectedCompletions) * 100),
      )
  const decaying = isDecaying(habit)
  const unitLabel = habit.frequency === 'weekly' ? 'week' : 'day'
  const isNewRecord =
    habit.currentStreak > 0 && habit.currentStreak >= habit.longestStreak

  function handleDelete() {
    void deleteHabit({ habitId: habit._id })
    void router.navigate({ to: '/habits' })
    toast.success('Habit removed on this device')
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-8">
      <header className="journal-panel flex items-start gap-4">
        <BackButton />
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {habit.title}
          </h1>
          {habit.description && (
            <p className="mt-1 text-sm whitespace-pre-wrap text-muted-foreground">
              {habit.description}
            </p>
          )}
          <p className="mt-2 flex items-center gap-2 text-muted-foreground/80">
            <Icon className={cn('size-3 opacity-70', meta.accent)} />
            <span className="label-meta">{meta.label}</span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span className="label-meta">
              {breaking ? 'breaking' : habit.frequency}
            </span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <span className="label-meta" data-numeric>
              {daysActive}d kept
            </span>
          </p>
        </div>
      </header>

      <div className="space-y-5 pb-6">
        {/* This habit's own run */}
        <motion.div
          {...stagger(0)}
          className="edge-lit rounded-lg border border-hairline-strong bg-card px-4 py-3.5 shadow-elev-1"
        >
          <div className="flex items-baseline justify-between gap-3 pb-3">
            <span className="label-meta text-muted-foreground">
              {breaking ? 'Days clean' : 'Days in a row'}
            </span>
            {isNewRecord && (
              <span className="label-meta text-primary">Personal best</span>
            )}
          </div>

          {habit.currentStreak === 0 ? (
            <p className="text-sm text-muted-foreground">
              {breaking
                ? habit.completedToday
                  ? 'Slipped today. Tomorrow starts a new run.'
                  : 'Today counts once it closes without a slip.'
                : 'No run going. Mark it today to start one.'}
            </p>
          ) : (
            <TallyWall
              count={habit.currentStreak}
              markedToday={!breaking && habit.completedToday}
              size={tallySizeFor(habit.currentStreak)}
            />
          )}

          <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-hairline pt-3">
            <p className="flex items-baseline gap-2">
              <span
                data-numeric
                className="font-mono text-2xl leading-none font-bold tracking-[-0.04em]"
              >
                {habit.currentStreak}
              </span>
              <span className="text-xs text-muted-foreground">
                {breaking ? 'clean in a row' : 'in a row'}
              </span>
            </p>
            <p className="font-mono text-[11px] text-muted-foreground">
              longest <span data-numeric>{habit.longestStreak}</span>
            </p>
          </div>
        </motion.div>

        {/* Figures */}
        <motion.dl {...stagger(1)}>
          <Line
            label={breaking ? 'Slips' : 'Marked'}
            value={String(habit.totalCompletions)}
          />
          <Line
            label={breaking ? 'Clean' : 'Kept'}
            value={`${completionRate}%`}
          />
          <Line label="XP" value={habit.xp.toLocaleString()} />
        </motion.dl>

        {habit.decayXp > 0 ? (
          <p className="-mt-3 font-mono text-[11px] text-muted-foreground">
            <span data-numeric>{habit.earnedXp}</span> earned{' '}
            <span className="text-destructive">
              − <span data-numeric>{habit.decayXp}</span> drained over{' '}
              <span data-numeric>{habit.decayedUnits}</span>{' '}
              {breaking ? 'slip day' : `missed ${unitLabel}`}
              {habit.decayedUnits === 1 ? '' : 's'}
            </span>
          </p>
        ) : habit.missedStreak > 0 ? (
          <p className="-mt-3 font-mono text-[11px] text-muted-foreground">
            <span data-numeric>{habit.missedStreak}</span>{' '}
            {breaking ? 'slip day' : unitLabel}
            {habit.missedStreak === 1 ? '' : 's'}{' '}
            {breaking ? 'in a row' : 'missed'} ·{' '}
            <span data-numeric>{habit.graceLeft}</span> left before XP drains
          </p>
        ) : null}

        {decaying && (
          <motion.div
            {...stagger(2)}
            className="flex items-start gap-2.5 border-t border-destructive/20 pt-3"
          >
            <TrendingDown className="mt-0.5 size-3.5 shrink-0 text-destructive/80" />
            <p className="min-w-0 text-[12px] leading-relaxed text-muted-foreground">
              {breaking
                ? `${DECAY_GRACE_UNITS} slip days in a row are forgiven — every one after that costs XP. One clean day stops the slide.`
                : `${DECAY_GRACE_UNITS} missed ${unitLabel}s are forgiven — every ${unitLabel} after that costs XP. Mark it once to stop the slide.`}
            </p>
          </motion.div>
        )}

        {/* Last 12 weeks */}
        <motion.div {...stagger(3)}>
          <h3 className="label-meta border-b border-hairline-strong pb-2 text-muted-foreground">
            Last 12 weeks
          </h3>
          <div className="pt-3">
            <WeeksSheet
              completions={completions}
              today={today}
              breaking={breaking}
              startedOn={format(new Date(habit._creationTime), 'yyyy-MM-dd')}
            />
          </div>
        </motion.div>

        {/* Every slip, with what led to it and when it was logged */}
        {breaking && slips !== undefined && (
          <motion.div {...stagger(4)}>
            <div className="flex items-baseline justify-between border-b border-hairline-strong pb-2">
              <h3 className="label-meta text-muted-foreground">Slips</h3>
              <span
                data-numeric
                className="font-mono text-[11px] text-muted-foreground"
              >
                {slips.length}
              </span>
            </div>
            {slips.length === 0 ? (
              <p className="pt-3 text-sm text-muted-foreground">
                No slips yet. Every closed day so far is clean.
              </p>
            ) : (
              <ul className="pt-1">
                {slips.map((slip) => (
                  <li
                    key={slip.date}
                    className="flex items-baseline justify-between gap-3 border-b border-hairline py-2.5 last:border-b-0"
                  >
                    <span className="min-w-0 text-[13px] break-words">
                      {slip.reason ?? (
                        <span className="text-muted-foreground/70">
                          No reason given
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-right font-mono text-[11px] text-muted-foreground">
                      <span data-numeric className="block">
                        {format(
                          new Date(slip.date + 'T12:00:00'),
                          'EEE d MMM yyyy',
                        )}
                      </span>
                      <span
                        data-numeric
                        className="block text-muted-foreground/60"
                      >
                        logged {format(slip.loggedAt, 'd MMM, HH:mm')}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}

        {/* Recent marks */}
        {!breaking && completions.length > 0 && (
          <motion.div {...stagger(4)}>
            <h3 className="label-meta border-b border-hairline-strong pb-2 text-muted-foreground">
              Recent marks
            </h3>
            <ul className="flex flex-wrap gap-x-3 gap-y-1.5 pt-3">
              {completions
                .slice(-10)
                .reverse()
                .map((date) => (
                  <li
                    key={date}
                    data-numeric
                    className="font-mono text-[11px] text-muted-foreground"
                  >
                    {format(new Date(date + 'T12:00:00'), 'd MMM')}
                  </li>
                ))}
            </ul>
          </motion.div>
        )}

        {!breaking && (
          <motion.div
            {...stagger(5)}
            className="flex items-start justify-between gap-4 border-t border-hairline pt-4"
          >
            <label htmlFor="habit-focus" className="min-w-0">
              <span className="block text-sm font-semibold">In focus</span>
              <span className="mt-0.5 block text-[12px] leading-relaxed text-muted-foreground">
                Up to three focus habits fill the last three hours of each day’s
                3-3-3 plan.
              </span>
            </label>
            <Switch
              id="habit-focus"
              checked={!!habit.focus}
              onCheckedChange={(focus) =>
                Promise.resolve()
                  .then(() => setFocus({ habitId: habit._id, focus }))
                  .catch((error: Error) => toast.error(error.message))
              }
            />
          </motion.div>
        )}

        <motion.div {...stagger(5)}>
          <HabitReminderEditor habit={habit} />
        </motion.div>

        <motion.div {...stagger(6)} className="pt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDelete}
            className="w-full gap-2 border-destructive/20 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-3" />
            Remove habit
          </Button>
        </motion.div>
      </div>
    </div>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-hairline py-2.5 last:border-b-0">
      <dt className="label-meta text-muted-foreground">{label}</dt>
      <dd data-numeric className="font-mono text-sm font-semibold">
        {value}
      </dd>
    </div>
  )
}

/**
 * Twelve weeks in the page's two inks: kept days in graphite, today in
 * terracotta. For a habit to break the marks are slips, drawn in red, and the
 * clean days between them take the graphite.
 */
function WeeksSheet({
  completions,
  today,
  breaking,
  startedOn,
}: {
  completions: Array<string>
  today: string
  breaking: boolean
  startedOn: string
}) {
  const kept = useMemo(() => new Set(completions), [completions])

  const weeks = useMemo(() => {
    const day = new Date(`${today}T00:00`)
    const gridStart = startOfWeek(subDays(day, 83), { weekStartsOn: 1 })
    const gridEnd = endOfWeek(day, { weekStartsOn: 1 })
    const allDays = eachDayOfInterval({ start: gridStart, end: gridEnd })

    const grid: Array<Array<Date>> = []
    for (let i = 0; i < allDays.length; i += 7) {
      grid.push(allDays.slice(i, i + 7))
    }
    return grid
  }, [today])

  const dayLabels = ['M', '', 'W', '', 'F', '', '']

  return (
    <div
      className="overflow-x-auto rounded-lg border border-hairline-strong bg-surface-sunken px-3 py-3"
      style={{ boxShadow: 'var(--elev-inset)' }}
    >
      <div className="flex min-w-fit" style={{ gap: GAP }}>
        <div className="flex shrink-0 flex-col" style={{ width: 14, gap: GAP }}>
          {dayLabels.map((label, i) => (
            <div
              key={i}
              className="flex items-center justify-end"
              style={{ height: CELL }}
            >
              <span className="label-meta leading-none text-muted-foreground/45">
                {label}
              </span>
            </div>
          ))}
        </div>

        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col" style={{ gap: GAP }}>
            {week.map((date) => {
              const dateStr = format(date, 'yyyy-MM-dd')
              const isMarked = kept.has(dateStr)
              const isToday = dateStr === today
              const isKept = breaking
                ? !isMarked && !isToday && dateStr >= startedOn
                : isMarked

              if (dateStr > today) {
                return (
                  <div key={dateStr} style={{ width: CELL, height: CELL }} />
                )
              }

              return (
                <Tooltip key={dateStr}>
                  <TooltipTrigger asChild>
                    <div
                      style={{
                        width: CELL,
                        height: CELL,
                        borderRadius: 1.5,
                        background:
                          breaking && isMarked
                            ? 'var(--destructive)'
                            : isToday
                              ? isKept
                                ? 'var(--primary)'
                                : 'color-mix(in srgb, var(--foreground) 6%, transparent)'
                              : isKept
                                ? 'color-mix(in srgb, var(--foreground) 72%, transparent)'
                                : 'color-mix(in srgb, var(--foreground) 6%, transparent)',
                        boxShadow: isToday
                          ? '0 0 0 1px var(--primary)'
                          : undefined,
                      }}
                    />
                  </TooltipTrigger>
                  <TooltipContent side="top" className="font-mono text-[11px]">
                    {breaking
                      ? isMarked
                        ? 'Slipped'
                        : isKept
                          ? 'Clean'
                          : isToday
                            ? 'In play'
                            : 'Before it began'
                      : isKept
                        ? 'Marked'
                        : 'Missed'}{' '}
                    · {format(date, 'd MMM')}
                  </TooltipContent>
                </Tooltip>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
