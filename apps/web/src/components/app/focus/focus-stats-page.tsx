import { useState } from 'react'
import { useQuery } from 'convex/react'
import { addMonths, addWeeks, addYears, format, parseISO } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { api } from '@todo/backend/convex/_generated/api'
import { hoursAndMinutes } from '@todo/backend/convex/pomodoro/timer'
import { rangeLabel } from '@todo/backend/convex/wrapped/cards'
import { FocusTimeline, TodayCards } from './focus-record'
import { useFocus } from './use-focus'
import type { Period } from '@todo/backend/convex/wrapped/validators'
import type { ReactNode } from 'react'
import { BackButton } from '@/components/app/back-button'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

const PERIODS: Array<{ value: Period; label: string }> = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]
const STEP = { week: addWeeks, month: addMonths, year: addYears }
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Where the focus time went, for any week, month or year. */
export function FocusStatsPage() {
  const { today } = useFocus()
  const [period, setPeriod] = useState<Period>('week')
  const [date, setDate] = useState<string>()
  const at = date ?? today
  const result = useQuery(api.pomodoro.queries.stats, { period, date: at })
  const step = (by: number) =>
    setDate(format(STEP[period](parseISO(at), by), 'yyyy-MM-dd'))
  const stats = result?.stats
  const bars =
    stats &&
    (period === 'year'
      ? Array.from({ length: 12 }, (_, month) => ({
          label: format(new Date(2000, month, 1), 'MMM'),
          minutes: stats.days
            .filter((d) => parseISO(d.date).getMonth() === month)
            .reduce((sum, d) => sum + d.minutes, 0),
        }))
      : stats.days.map((d) => ({
          label: format(parseISO(d.date), period === 'week' ? 'EEE' : 'd'),
          minutes: d.minutes,
        })))
  const change = stats ? Math.round(stats.minutes - stats.minutesPrev) : 0
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 p-2 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton />
          <h2 className="text-sm font-semibold text-muted-foreground">
            Focus statistics
          </h2>
        </div>
        <div role="tablist" className="flex rounded-lg bg-surface-sunken p-1 text-sm">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              role="tab"
              aria-selected={p.value === period}
              onClick={() => setPeriod(p.value)}
              className={`rounded-md px-3 py-1 ${p.value === period ? 'bg-card font-semibold shadow-elev-1' : 'text-muted-foreground'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </header>

      <TodayCards today={today} />

      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon-sm" aria-label="Earlier" onClick={() => step(-1)}>
          <ChevronLeft className="size-4" />
        </Button>
        <p className="text-sm font-semibold">
          {result ? rangeLabel({ period, ...result }) : '…'}
        </p>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Later"
          disabled={!!result && result.end >= today}
          onClick={() => step(1)}
        >
          <ChevronRight className="size-4" />
        </Button>
      </div>

      {!stats || !bars ? (
        <Skeleton className="h-96 w-full rounded-xl" />
      ) : !stats.minutes ? (
        <p className="rounded-xl border border-dashed border-hairline-strong p-10 text-center text-sm text-muted-foreground">
          No focus time here yet. Start a pomodoro and it will show up.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile
              label="Focus time"
              value={hoursAndMinutes(stats.minutes)}
              hint={
                stats.minutesPrev
                  ? `${change >= 0 ? '+' : '−'}${hoursAndMinutes(Math.abs(change))} on last ${period}`
                  : undefined
              }
            />
            <Tile
              label="Pomodoros"
              value={String(stats.pomos)}
              hint={stats.stopped ? `${stats.stopped} cut short` : 'None cut short'}
            />
            <Tile
              label="Active days"
              value={String(stats.activeDays)}
              hint={stats.streak > 1 ? `${stats.streak} in a row` : undefined}
            />
            <Tile
              label="First 3 hours"
              value={stats.deepDays ? `${stats.deepHit} of ${stats.deepDays}` : '–'}
              hint={stats.deepDays ? 'Days that hit the goal' : 'None tracked'}
            />
          </div>

          <Section title="Over time">
            <Bars items={bars.map((b) => ({ label: b.label, value: b.minutes }))} />
          </Section>
          <div className="grid gap-6 sm:grid-cols-2">
            <Section title="By hour started">
              <Bars
                items={stats.byHour.map((value, hour) => ({
                  label: hour % 6 === 0 ? String(hour) : '',
                  value,
                }))}
              />
            </Section>
            <Section title="By weekday">
              <Bars
                items={stats.byWeekday.map((value, day) => ({
                  label: WEEKDAYS[day],
                  value,
                }))}
              />
            </Section>
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <Section title="Tasks">
              <Ranked
                rows={[
                  ...stats.tasks.map((t) => ({
                    title: t.title,
                    minutes: t.minutes,
                    detail: `${t.pomos} ${t.pomos === 1 ? 'pomo' : 'pomos'}`,
                  })),
                  ...(stats.unassignedMinutes
                    ? [{ title: 'No task', minutes: stats.unassignedMinutes }]
                    : []),
                ]}
              />
            </Section>
            <Section title="Lists">
              {stats.lists.length ? (
                <Ranked rows={stats.lists} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  Nothing filed in a list yet.
                </p>
              )}
            </Section>
          </div>
        </>
      )}

      <Section title="Focus record">
        <FocusTimeline today={today} />
      </Section>
    </div>
  )
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-hairline bg-card p-4 shadow-elev-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p data-numeric className="mt-1 text-2xl font-bold tracking-tight">
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-hairline bg-card p-4 shadow-elev-1">
      <h3 className="mb-4 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function Bars({ items }: { items: Array<{ label: string; value: number }> }) {
  const top = Math.max(...items.map((i) => i.value), 1)
  return (
    <div className="flex h-32 items-end gap-0.5 sm:gap-1">
      {items.map((item, i) => (
        <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
          <div
            title={`${item.label ? `${item.label}: ` : ''}${hoursAndMinutes(item.value)}`}
            className="w-full rounded-sm"
            style={{
              height: `${(item.value / top) * 100}%`,
              minHeight: item.value ? 3 : 0,
              background:
                item.value === top ? 'var(--primary)' : 'color-mix(in srgb, var(--primary) 45%, transparent)',
            }}
          />
          <span className="h-3 text-[10px] leading-3 whitespace-nowrap text-muted-foreground">
            {item.label}
          </span>
        </div>
      ))}
    </div>
  )
}

function Ranked({
  rows,
}: {
  rows: Array<{ title: string; minutes: number; detail?: string }>
}) {
  const top = Math.max(...rows.map((r) => r.minutes), 1)
  return (
    <ol className="flex flex-col gap-3">
      {rows.map((row, i) => (
        <li key={i}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate">{row.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {hoursAndMinutes(row.minutes)}
              {row.detail ? ` · ${row.detail}` : ''}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-surface-sunken">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(row.minutes / top) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  )
}
