import { createFileRoute } from '@tanstack/react-router'
import { format, subDays } from 'date-fns'
import { ChartNoAxesColumn, ListChecks } from 'lucide-react'
import { HabitsPageSkeleton } from '@/components/app/habits/habits-page-skeleton'
import { useLocalQuery, useNow } from '@/state/hooks'
import { HabitGroup } from '@/components/app/habits/habit-row'
import { HabitProgress } from '@/components/app/habits/habit-progress'
import { CreateHabitDialog } from '@/components/app/habits/create-habit-dialog'
import { HabitsEmptyState } from '@/components/app/habits/habits-empty-state'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import '@/components/app/habits/habits.css'

export const Route = createFileRoute('/(app)/habits/')({
  pendingComponent: HabitsPageSkeleton,
  component: HabitsPage,
})

function HabitsPage() {
  const now = useNow()
  const today = format(now, 'yyyy-MM-dd')
  const all = useLocalQuery('getHabitsWithStatus', { today })
  const building = all.filter((h) => h.goal !== 'break')
  const breaking = all.filter((h) => h.goal === 'break')
  const done = building.filter((h) =>
    h.frequency === 'weekly' ? h.checkedInThisWeek : h.completedToday,
  ).length
  const days = Array.from({ length: 7 }, (_, i) => subDays(now, 6 - i))
  return (
    <div className="journal habit-book">
      <header className="panorama meadow">
        <time dateTime={today} className="text-sm font-medium">
          {format(now, 'EEEE, d MMMM')}
        </time>
        <h1>Habits</h1>
        {building.length > 0 ? (
          <div className="habit-summary">
            <progress
              className="day-progress"
              aria-label="Goals met"
              value={done}
              max={building.length}
            />
            <span aria-live="polite">
              {done === building.length
                ? 'All goals met for today'
                : `${done} of ${building.length} goals met`}
            </span>
          </div>
        ) : (
          <p>
            {breaking.length
              ? 'Only log a slip if it happens.'
              : 'Start with one small change.'}
          </p>
        )}
      </header>
      {all.length === 0 ? (
        <HabitsEmptyState />
      ) : (
        <Tabs defaultValue="check" className="mt-5 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList aria-label="Habit views" className="h-10 rounded-xl p-1">
              <TabsTrigger value="check" className="gap-1.5 rounded-lg sm:px-4">
                <ListChecks />
                Check-ins
              </TabsTrigger>
              <TabsTrigger
                value="progress"
                className="gap-1.5 rounded-lg sm:px-4"
              >
                <ChartNoAxesColumn />
                Progress
              </TabsTrigger>
            </TabsList>
            <CreateHabitDialog />
          </div>
          <TabsContent value="check" className="space-y-4">
            {building.length > 0 && (
              <HabitGroup habits={building} days={days} today={today} />
            )}
            {breaking.length > 0 && (
              <HabitGroup habits={breaking} days={days} today={today} />
            )}
          </TabsContent>
          <TabsContent value="progress">
            <HabitProgress habits={all} now={now} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}
