import { createFileRoute } from '@tanstack/react-router'
import { TrendingDown } from 'lucide-react'
import { endOfWeek, format, startOfWeek, subDays } from 'date-fns'
import { AnimatePresence, motion } from 'motion/react'
import { isDecaying } from '@todo/backend/convex/habits/xp'
import type { ReactNode } from 'react'
import type { HabitWithStatus } from '@/types/global'
import { HabitsPageSkeleton } from '@/components/app/habits/habits-page-skeleton'
import { useLocalQuery, useNow } from '@/state/hooks'
import { computeRun } from '@/components/app/habits/habit-helpers'
import { RunWall } from '@/components/app/habits/run-wall'
import { HabitRow } from '@/components/app/habits/habit-row'
import { BreakRow } from '@/components/app/habits/break-row'
import { StatTiles } from '@/components/app/habits/stat-tiles'
import '@/components/app/day/today.css'
import { InkLegend, YearSheet } from '@/components/app/habits/year-sheet'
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
  const totalDecay = allHabits.reduce((sum, h) => sum + h.decayXp, 0)
  const decayingHabits = allHabits.filter(isDecaying)
  const run = computeRun(activityData, today)
  const marksThisYear = Object.values(activityData).reduce((s, n) => s + n, 0)

  const weeklyPossible = totalHabits * 7
  const weeklyRate = weeklyPossible > 0 ? Math.round((weekCompletions / weeklyPossible) * 100) : 0

  return (
    <div className="journal">
      <header className="panorama meadow mb-4">
        <h1>Habits</h1>
        {totalHabits > 0 ? (
          <div className="flex items-center gap-3 text-sm font-medium">
            <progress
              className="day-progress"
              aria-label="Habits checked in today"
              value={doneToday}
              max={totalHabits}
            />
            <span aria-live="polite">
              {doneToday === totalHabits
                ? 'All habits checked in today'
                : `${doneToday} of ${totalHabits} checked in today`}
            </span>
          </div>
        ) : (
          <p>
            {breaking.length
              ? 'Keep your streak going.'
              : 'Start with one small change.'}
          </p>
        )}
        <CreateHabitDialog />
      </header>
      {allHabits.length === 0 ? (
        <HabitsEmptyState />
      ) : (
        <>
          <StatTiles
            run={run}
            weeklyRate={weeklyRate}
            weekCompletions={weekCompletions}
            totalXP={totalXP}
            totalDecay={totalDecay}
          />
          <div className="daily-columns habit-columns">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...RISE, delay: 0.06 }}
              className="daily-list space-y-7"
            >
              {totalHabits > 0 && (
                <section aria-label="Habits to build">
                  <SectionHead
                    title="Build"
                    note={`${doneToday}/${totalHabits} today`}
                  />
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
                </section>
              )}
              {breaking.length > 0 && (
                <BreakingSection habits={breaking} today={today} />
              )}
            </motion.div>
            <aside className="daily-tools grid gap-4" aria-label="This week">
              <RunWall run={run} today={today} activity={activityData} />
              {decayingHabits.length > 0 && (
                <p className="journal-panel flex items-start gap-2 text-sm text-muted-foreground">
                  <TrendingDown className="mt-0.5 size-4 shrink-0 text-destructive" />
                  <span>
                    <span className="font-medium text-foreground">
                      {decayingHabits.length === 1
                        ? decayingHabits[0].title + ' is'
                        : decayingHabits.length + ' habits are'}
                    </span>{' '}
                    draining XP. Mark one to stop the slide.
                  </span>
                </p>
              )}
            </aside>
          </div>
          {totalHabits > 0 && (
            <section
              className="journal-panel mt-6"
              aria-label="The last twelve months"
            >
              <SectionHead
                title="Last 12 months"
                note={
                  <span className="flex items-center gap-4">
                    <InkLegend />
                    {marksThisYear.toLocaleString()}{' '}
                    {marksThisYear === 1 ? 'check-in' : 'check-ins'}
                  </span>
                }
              />
              <div className="pt-3">
                <YearSheet
                  activityData={activityData}
                  totalHabits={totalHabits}
                />
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function SectionHead({ title, note }: { title: string; note: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-hairline pb-3">
      <h2 className="text-lg font-bold tracking-tight">{title}</h2>
      <span className="text-xs font-medium text-muted-foreground">{note}</span>
    </div>
  )
}

/** Habits to break: no daily mark, just slips logged and clean days counted. */
function BreakingSection({ habits, today }: { habits: Array<HabitWithStatus>; today: string }) {
  const slippedToday = habits.filter((h) => h.completedToday).length
  return (
    <section aria-label="Habits to break">
      <SectionHead
        title="Break"
        note={slippedToday ? `${slippedToday} slipped today` : 'Clean so far today'}
      />
      <ul>
        <AnimatePresence mode="popLayout">
          {habits.map((habit, i) => (
            <BreakRow key={habit._id} habit={habit} index={i} today={today} />
          ))}
        </AnimatePresence>
      </ul>
    </section>
  )
}
