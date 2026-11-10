import { createFileRoute } from '@tanstack/react-router'
import { endOfWeek, format, startOfWeek, subDays } from 'date-fns'
import { AnimatePresence, motion } from 'motion/react'
import { isDecaying } from '@todo/backend/convex/habits/xp'
import type { HabitWithStatus } from '@/types/global'
import { HabitsPageSkeleton } from '@/components/app/habits/habits-page-skeleton'
import { useLocalQuery, useNow } from '@/state/hooks'
import { BackButton } from '@/components/app/back-button'
import { computeRun } from '@/components/app/habits/habit-helpers'
import { RunWall } from '@/components/app/habits/run-wall'
import { HabitRow } from '@/components/app/habits/habit-row'
import { BreakRow } from '@/components/app/habits/break-row'
import { StandingLedger } from '@/components/app/habits/standing-ledger'
import { YearSheet } from '@/components/app/habits/year-sheet'
import { CreateHabitDialog } from '@/components/app/habits/create-habit-dialog'
import { HabitsEmptyState } from '@/components/app/habits/habits-empty-state'

export const Route = createFileRoute('/(app)/habits/')({
  loader: async () => {},
  pendingComponent: HabitsPageSkeleton,
  component: HabitsPage,
})

const RISE = { duration: 0.42, ease: [0.22, 1, 0.36, 1] } as const

function HabitsPage() {
  const now = useNow()
  const today = format(now, 'yyyy-MM-dd')
  const weekStart = format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const weekEnd = format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const yearStart = format(subDays(now, 364), 'yyyy-MM-dd')

  const allHabits = useLocalQuery('getHabitsWithStatus', {
    today,
  })
  const habits = allHabits.filter((h) => h.goal !== 'break')
  const breaking = allHabits.filter((h) => h.goal === 'break')
  const activityData = useLocalQuery('getActivityData', {
    startDate: yearStart,
    endDate: today,
  })
  const weekCompletions = useLocalQuery('getWeekCompletions', {
    startDate: weekStart,
    endDate: weekEnd,
  })

  const doneToday = habits.filter((h) => h.completedToday).length
  const totalHabits = habits.length
  const totalXP = allHabits.reduce((sum, h) => sum + h.xp, 0)
  const totalEarned = allHabits.reduce((sum, h) => sum + h.earnedXp, 0)
  const totalDecay = allHabits.reduce((sum, h) => sum + h.decayXp, 0)
  const decayingHabits = allHabits.filter(isDecaying)
  const run = computeRun(activityData, today)
  const marksThisYear = Object.values(activityData).reduce((s, n) => s + n, 0)

  const weeklyPossible = totalHabits * 7
  const weeklyRate =
    weeklyPossible > 0
      ? Math.round((weekCompletions / weeklyPossible) * 100)
      : 0

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col p-4 sm:p-6">
      <header className="mb-6 flex items-center justify-between gap-4 sm:mb-8">
        <div className="flex min-w-0 items-center gap-4">
          <BackButton />
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              Habits
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {totalHabits === 0
                ? breaking.length
                  ? 'Every quiet day counts as a clean one.'
                  : 'One mark a day is the whole method.'
                : doneToday === totalHabits
                  ? 'All marked. The day is closed.'
                  : `${totalHabits - doneToday} left to mark today`}
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <CreateHabitDialog />
        </div>
      </header>

      {allHabits.length === 0 ? (
        <HabitsEmptyState />
      ) : totalHabits === 0 ? (
        <div className="w-full flex-1 pb-8">
          <BreakingSection habits={breaking} today={today} />
        </div>
      ) : (
        <div className="w-full flex-1 space-y-6 pb-8">
          <RunWall
            run={run}
            today={today}
            doneToday={doneToday}
            totalHabits={totalHabits}
          />

          <div className="grid gap-6 lg:grid-cols-12">
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...RISE, delay: 0.06 }}
              className="lg:col-span-8"
              aria-label="Today's habits"
            >
              <div className="flex items-baseline justify-between border-b border-hairline-strong pb-2">
                <h2 className="label-meta text-muted-foreground">Today</h2>
                <span
                  data-numeric
                  className="font-mono text-[11px] font-semibold text-muted-foreground"
                >
                  {doneToday}/{totalHabits}
                </span>
              </div>

              <ul>
                <AnimatePresence mode="popLayout">
                  {habits.map((habit, i) => (
                    <HabitRow
                      key={habit._id}
                      habit={habit}
                      index={i}
                      today={today}
                    />
                  ))}
                </AnimatePresence>
              </ul>

              {breaking.length > 0 && (
                <div className="mt-6">
                  <BreakingSection habits={breaking} today={today} />
                </div>
              )}
            </motion.section>

            <div className="lg:col-span-4">
              <StandingLedger
                doneToday={doneToday}
                totalHabits={totalHabits}
                weeklyRate={weeklyRate}
                weekCompletions={weekCompletions}
                totalXP={totalXP}
                totalEarned={totalEarned}
                totalDecay={totalDecay}
                decayingHabits={decayingHabits}
              />
            </div>
          </div>

          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...RISE, delay: 0.12 }}
            aria-label="The last twelve months"
          >
            <div className="flex items-baseline justify-between border-b border-hairline-strong pb-2">
              <h2 className="label-meta text-muted-foreground">
                Last 12 months
              </h2>
              <span
                data-numeric
                className="font-mono text-[11px] font-semibold text-muted-foreground"
              >
                {marksThisYear.toLocaleString()} marks
              </span>
            </div>
            <div className="pt-3">
              <YearSheet
                activityData={activityData}
                totalHabits={totalHabits}
              />
            </div>
          </motion.section>
        </div>
      )}
    </div>
  )
}

/** Habits to break: no daily mark, just slips logged and clean days counted. */
function BreakingSection({
  habits,
  today,
}: {
  habits: Array<HabitWithStatus>
  today: string
}) {
  const slippedToday = habits.filter((h) => h.completedToday).length
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...RISE, delay: 0.09 }}
      aria-label="Habits to break"
    >
      <div className="flex items-baseline justify-between border-b border-hairline-strong pb-2">
        <h2 className="label-meta text-muted-foreground">Breaking</h2>
        <span className="font-mono text-[11px] font-semibold text-muted-foreground">
          {slippedToday
            ? `${slippedToday} slipped today`
            : 'Clean so far today'}
        </span>
      </div>
      <ul>
        <AnimatePresence mode="popLayout">
          {habits.map((habit, i) => (
            <BreakRow key={habit._id} habit={habit} index={i} today={today} />
          ))}
        </AnimatePresence>
      </ul>
    </motion.section>
  )
}
