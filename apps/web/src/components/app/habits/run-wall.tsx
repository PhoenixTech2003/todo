import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { Check, Flame } from 'lucide-react'
import type { Run } from './habit-helpers'

export function RunWall({
  run,
  today,
  activity,
}: {
  run: Run
  today: string
  activity: Record<string, number>
}) {
  const monday = startOfWeek(parseISO(today), { weekStartsOn: 1 })
  return (
    <section className="journal-panel" aria-label="Weekly check-ins">
      <h2 className="flex items-center gap-2 font-semibold">
        <Flame size={19} className="text-orange-500" /> {run.length}{' '}
        {run.length === 1 ? 'day' : 'days'} in a row
      </h2>
      <ol className="grid grid-cols-7 gap-1 my-5">
        {Array.from({ length: 7 }, (_, i) => {
          const date = addDays(monday, i)
          const key = format(date, 'yyyy-MM-dd')
          const count = activity[key] ?? 0
          return (
            <li
              key={key}
              aria-label={
                format(date, 'EEEE d MMMM') + ', ' + count + ' check-ins'
              }
              title={count + ' check-ins'}
              className="flex flex-col items-center gap-2 text-xs text-muted-foreground"
            >
              {format(date, 'EEEEE')}
              <span
                aria-current={key === today ? 'date' : undefined}
                className={
                  'grid place-items-center rounded-full aspect-square w-full max-w-8 aria-current:ring-2 ring-offset-2 ring-offset-card ring-primary ' +
                  (count ? 'bg-chart-3 text-background' : 'bg-muted')
                }
              >
                {count ? <Check size={14} /> : format(date, 'd')}
              </span>
            </li>
          )
        })}
      </ol>
      <div className="flex flex-wrap justify-between gap-1 text-xs text-muted-foreground">
        <span>Best run · {run.longest}d</span>
        {run.startedOn && (
          <span>Since {format(parseISO(run.startedOn), 'd MMM')}</span>
        )}
      </div>
    </section>
  )
}
