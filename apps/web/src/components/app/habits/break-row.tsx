import { useState } from 'react'
import { toast } from 'sonner'
import { motion } from 'motion/react'
import { format, subDays } from 'date-fns'
import { Trash2 } from 'lucide-react'
import { isDecaying } from '@todo/backend/convex/habits/xp'
import { CATEGORY_FILL, CATEGORY_META } from './habit-helpers'
import { HabitDetailSheet } from './habit-detail-sheet'
import { SlipLogger } from './slip-logger'
import type { HabitWithStatus } from '@/types/global'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { cn } from '@/lib/utils'

/**
 * A habit to break, ruled like a habit row but read the other way round:
 * nothing needs marking on a good day. The control logs a slip, and the
 * standing counts clean days since the last one.
 */
export function BreakRow({
  habit,
  index,
  today,
}: {
  habit: HabitWithStatus
  index: number
  today: string
}) {
  const toggle = useLocalMutation('toggleHabitCompletion')
  const deleteHabit = useLocalMutation('deleteHabit')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [logging, setLogging] = useState(false)
  const meta = CATEGORY_META[habit.category]
  const Icon = meta.icon
  const slipped = habit.completedToday

  function handleDelete() {
    void deleteHabit({ habitId: habit._id })
    toast.success('Habit removed on this device')
  }

  return (
    <>
      <motion.li
        layout
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{
          duration: 0.24,
          delay: index * 0.035,
          ease: [0.22, 1, 0.36, 1],
        }}
        className="group/row relative flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-hairline py-2.5 pr-1 transition-colors duration-200 last:border-b-0 hover:bg-accent/45 sm:flex-nowrap sm:gap-4"
      >
        {slipped ? (
          <button
            onClick={() =>
              void toggle({ habitId: habit._id, date: today, completed: false })
            }
            className="label-meta -my-1 w-16 shrink-0 rounded-sm border border-destructive/30 px-1.5 py-1 text-destructive transition-colors hover:bg-destructive/10"
            aria-label={`Undo today's slip on ${habit.title}`}
          >
            Slipped
          </button>
        ) : (
          <SlipLogger
            habitId={habit._id}
            date={today}
            today={today}
            open={logging}
            onOpenChange={setLogging}
          >
            <button
              className="label-meta -my-1 w-16 shrink-0 rounded-sm border border-hairline-strong px-1.5 py-1 text-muted-foreground transition-colors hover:border-destructive/40 hover:text-destructive"
              aria-label={`Log a slip on ${habit.title} today`}
            >
              Log slip
            </button>
          </SlipLogger>
        )}

        <button
          onClick={() => setSheetOpen(true)}
          className="flex min-w-0 flex-1 items-baseline gap-2.5 rounded-sm text-left sm:gap-3"
          aria-label={`Open ${habit.title}`}
        >
          <span className="shrink-0 truncate text-[15px] leading-snug font-medium text-foreground">
            {habit.title}
          </span>
          <span
            aria-hidden="true"
            className="hidden min-w-4 flex-1 translate-y-[-3px] border-b border-dotted border-hairline-strong/60 sm:block"
          />
          <span className="hidden shrink-0 items-center gap-1.5 md:flex">
            <Icon className={cn('size-3 opacity-70', meta.accent)} />
            <span className="label-meta text-muted-foreground/70">
              {meta.label}
            </span>
          </span>
        </button>

        <CleanStrip habit={habit} today={today} />

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <span
            data-numeric
            title={
              isDecaying(habit)
                ? `Draining ${habit.decayXp} XP — ${habit.missedStreak} slips in a row`
                : `${habit.currentStreak} clean days in a row`
            }
            className={cn(
              'font-mono text-xs font-semibold tabular-nums',
              isDecaying(habit)
                ? 'text-destructive'
                : habit.currentStreak >= 7
                  ? 'text-foreground'
                  : 'text-muted-foreground',
            )}
          >
            {habit.currentStreak}
            <span className="font-normal text-muted-foreground/60">
              d clean
            </span>
          </span>

          <button
            onClick={handleDelete}
            className="rounded-sm p-1.5 text-muted-foreground/0 transition-colors duration-200 group-hover/row:text-muted-foreground/45 hover:!text-destructive focus-visible:text-destructive"
            aria-label={`Remove ${habit.title}`}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      </motion.li>

      <HabitDetailSheet
        habit={habit}
        today={today}
        open={sheetOpen}
        onOpenChange={setSheetOpen}
      />
    </>
  )
}

/**
 * The last seven days: clean days filled, slips in red, today still open.
 * A day can be given a slip after the fact, or have one taken back.
 */
function CleanStrip({
  habit,
  today,
}: {
  habit: HabitWithStatus
  today: string
}) {
  const toggle = useLocalMutation('toggleHabitCompletion')
  const [picking, setPicking] = useState<string | null>(null)
  const anchor = new Date(`${today}T12:00:00`)
  const days = Array.from({ length: 7 }, (_, i) => subDays(anchor, 6 - i))
  const slips = useLocalQuery('getHabitCompletions', {
    habitId: habit._id,
    startDate: format(days[0], 'yyyy-MM-dd'),
    endDate: today,
  })
  const started = format(new Date(habit._creationTime), 'yyyy-MM-dd')

  return (
    <div
      role="group"
      aria-label={`${habit.title}, last seven days`}
      className="order-last flex w-full gap-1 pl-[4.75rem] sm:order-none sm:w-auto sm:pl-0"
    >
      {days.map((day) => {
        const key = format(day, 'yyyy-MM-dd')
        const slipped = slips.includes(key)
        const clean = !slipped && key < today && key >= started
        const label = format(day, 'EEEE d MMMM')
        const cell = (
          <button
            type="button"
            aria-label={`${label}: ${slipped ? 'slipped' : clean ? 'clean' : 'open'}`}
            title={format(day, 'EEE d MMM')}
            onClick={
              slipped
                ? () =>
                    void toggle({
                      habitId: habit._id,
                      date: key,
                      completed: false,
                    })
                : undefined
            }
            className="group/day flex w-6 flex-col items-center gap-1 rounded-sm py-0.5 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span
              className={cn(
                'h-1.5 w-full rounded-full transition-colors duration-200',
                slipped
                  ? 'bg-destructive'
                  : clean
                    ? CATEGORY_FILL[habit.category]
                    : 'bg-surface-sunken group-hover/day:bg-muted-foreground/25',
              )}
            />
            <span
              className={cn(
                'font-mono text-[9px] leading-none',
                key === today
                  ? 'font-bold text-foreground'
                  : 'text-muted-foreground/70',
              )}
            >
              {format(day, 'EEEEE')}
            </span>
          </button>
        )
        return slipped ? (
          <span key={key}>{cell}</span>
        ) : (
          <SlipLogger
            key={key}
            habitId={habit._id}
            date={key}
            today={today}
            open={picking === key}
            onOpenChange={(open) => setPicking(open ? key : null)}
          >
            {cell}
          </SlipLogger>
        )
      })}
    </div>
  )
}
