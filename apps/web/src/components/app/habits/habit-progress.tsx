import { addDays, format, startOfWeek, subDays } from 'date-fns'
import { Flame, Sparkles } from 'lucide-react'
import { computeRun, getLevel } from './habit-helpers'
import { InkLegend, YearSheet } from './year-sheet'
import type { HabitWithStatus } from '@/types/global'
import { useLocalQuery } from '@/state/hooks'

export function HabitProgress({
  habits,
  now,
}: {
  habits: Array<HabitWithStatus>
  now: Date
}) {
  const today = format(now, 'yyyy-MM-dd')
  const activity = useLocalQuery('getActivityData', {
    startDate: format(subDays(now, 364), 'yyyy-MM-dd'),
    endDate: today,
  })
  const run = computeRun(activity, today)
  const total = habits.reduce((sum, h) => sum + h.xp, 0)
  const decay = habits.reduce((sum, h) => sum + h.decayXp, 0)
  const level = getLevel(total)
  const left = Math.max(0, level.xpNeeded - level.xpInLevel)
  const breaking = habits.filter((h) => h.goal === 'break')
  const count = habits.length - breaking.length
  const year = Object.values(activity).reduce((sum, n) => sum + n, 0)
  const monday = startOfWeek(now, { weekStartsOn: 1 })
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const week = days.reduce(
    (sum, d) => sum + (activity[format(d, 'yyyy-MM-dd')] ?? 0),
    0,
  )
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {count > 0 && (
        <section className="journal-panel">
          <h2 className="text-lg font-bold tracking-tight">This week</h2>
          <p className="text-sm text-muted-foreground">
            {week} {week === 1 ? 'check-in' : 'check-ins'} since Monday
          </p>
          <ol className="mt-4 grid grid-cols-7 gap-2">
            {days.map((day) => {
              const key = format(day, 'yyyy-MM-dd')
              const n = activity[key] ?? 0
              return (
                <li
                  key={key}
                  className="flex flex-col items-center gap-1 text-xs text-muted-foreground"
                  aria-label={`${format(day, 'EEEE d MMM')}, ${n} check-ins`}
                >
                  <span className="font-semibold text-foreground">
                    {key > today ? '–' : n}
                  </span>
                  <div className="flex h-16 w-full max-w-10 items-end overflow-hidden rounded-lg bg-muted">
                    <div
                      className="w-full rounded-lg bg-chart-3"
                      style={{ height: `${(100 * n) / count}%` }}
                    />
                  </div>
                  {format(day, 'EEE')}
                </li>
              )
            })}
          </ol>
        </section>
      )}
      <section className="journal-panel flex flex-col justify-center gap-4">
        {count > 0 && (
          <div className="border-b border-hairline pb-4">
            <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
              <Flame size={18} className="text-orange-500" />
              {run.length}-day streak
            </h2>
            <p className="text-sm text-muted-foreground">
              Best in 12 months · {run.longest}{' '}
              {run.longest === 1 ? 'day' : 'days'}
            </p>
          </div>
        )}
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <Sparkles size={18} className="text-primary" />
            Level {level.level} · {level.title}
          </h2>
          <progress
            className="day-progress my-2 block"
            aria-label="Level progress"
            value={level.progress}
            max={100}
          />
          <div className="flex flex-wrap justify-between gap-1 text-sm text-muted-foreground">
            <span>{total.toLocaleString()} XP</span>
            <span>{left.toLocaleString()} XP to next level</span>
          </div>
          {decay > 0 && (
            <p className="mt-2 text-sm text-destructive">
              {decay} XP lost to missed goals
            </p>
          )}
        </div>
      </section>
      {count > 0 && (
        <section className="journal-panel md:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold tracking-tight">
                Last 12 months
              </h2>
              <p className="text-sm text-muted-foreground">
                {year.toLocaleString()} {year === 1 ? 'check-in' : 'check-ins'}
              </p>
            </div>
            <InkLegend />
          </div>
          <YearSheet
            today={today}
            activityData={activity}
            totalHabits={count}
          />
        </section>
      )}
      {breaking.length > 0 && (
        <section
          className={count ? 'journal-panel md:col-span-2' : 'journal-panel'}
        >
          <h2 className="mb-2 text-lg font-bold tracking-tight">
            Clean days in a row
          </h2>
          {breaking.map((h) => (
            <div
              key={h._id}
              className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline py-3 text-sm"
            >
              <span className="min-w-0 truncate font-medium">{h.title}</span>
              <span className="text-muted-foreground">
                <strong className="text-chart-3">{h.currentStreak} now</strong>{' '}
                · {h.longestStreak} best
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
