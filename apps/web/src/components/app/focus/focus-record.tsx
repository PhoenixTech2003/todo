import { usePaginatedQuery, useQuery } from 'convex/react'
import { format, parseISO } from 'date-fns'
import { formatInTimeZone } from 'date-fns-tz'
import { api } from '@todo/backend/convex/_generated/api'
import { hoursAndMinutes } from '@todo/backend/convex/pomodoro/timer'
import type { Doc } from '@todo/backend/convex/_generated/dataModel'
import { Button } from '@/components/ui/button'

type Session = Doc<'pomodoroSessions'>

const PAGE = 20

const timeOf = (session: Session, at: number) =>
  formatInTimeZone(at, session.timeZone, 'HH:mm')

/** Today's pomodoros and focus time. */
export function TodayCards({ today }: { today: string }) {
  const stats = useQuery(api.pomodoro.queries.today, { today })
  return (
    <div className="grid grid-cols-2 gap-3">
      <Card label="Sessions" value={stats ? String(stats.pomos) : '–'} />
      <Card
        label="Today’s focus"
        value={stats ? hoursAndMinutes(stats.minutes) : '–'}
      />
    </div>
  )
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-hairline bg-card p-3 shadow-elev-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p data-numeric className="mt-1 text-2xl font-bold tracking-tight">
        {value}
      </p>
    </div>
  )
}

/** Every focus block, today first, then earlier days a page at a time. */
export function FocusTimeline({ today }: { today: string }) {
  const current = useQuery(api.pomodoro.queries.today, { today })
  const { results, status, loadMore } = usePaginatedQuery(
    api.pomodoro.queries.history,
    { before: today },
    { initialNumItems: PAGE },
  )
  const days = new Map<string, Array<Session>>()
  for (const session of results)
    days.set(session.date, [...(days.get(session.date) ?? []), session])
  return (
    <div className="flex flex-col gap-5">
      <Day
        title="Today"
        sessions={current?.sessions ?? []}
        empty="Nothing yet today."
      />
      {[...days].map(([date, sessions]) => (
        <Day
          key={date}
          title={format(parseISO(date), 'MMM d')}
          sessions={sessions}
        />
      ))}
      {status === 'CanLoadMore' && (
        <Button variant="outline" size="sm" onClick={() => loadMore(PAGE)}>
          Earlier sessions · {results.length} loaded
        </Button>
      )}
      {status === 'LoadingMore' && (
        <p className="text-center text-xs text-muted-foreground">Loading…</p>
      )}
    </div>
  )
}

function Day({
  title,
  sessions,
  empty,
}: {
  title: string
  sessions: Array<Session>
  empty?: string
}) {
  return (
    <section>
      <h4 className="mb-2 text-sm font-semibold text-muted-foreground">
        {title}
      </h4>
      {sessions.length ? (
        <ol>
          {sessions.map((session, i) => (
            <Entry
              key={session._id}
              session={session}
              last={i === sessions.length - 1}
            />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  )
}

function Entry({ session, last }: { session: Session; last: boolean }) {
  const end = session.endedAt ?? session.startedAt + session.focusedMs
  const finished = session.outcome === 'completed'
  return (
    <li className="relative flex gap-3 pb-3">
      {!last && (
        <span
          aria-hidden="true"
          className="absolute top-7 bottom-0 left-[11px] w-px bg-[color-mix(in_srgb,var(--primary)_40%,transparent)]"
        />
      )}
      <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden="true">
        <circle
          cx="12"
          cy="12"
          r="12"
          fill="color-mix(in srgb, var(--primary) 14%, transparent)"
        />
        <circle
          cx="12"
          cy="13"
          r="5.5"
          fill={finished ? 'var(--primary)' : 'none'}
          stroke="var(--primary)"
          strokeWidth="1.5"
        />
        <path
          d="M12 7.5 L10 6 M12 7.5 L14 6"
          stroke="var(--primary)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-muted-foreground tabular-nums">
            {timeOf(session, session.startedAt)} – {timeOf(session, end)}
          </span>
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {hoursAndMinutes(session.focusedMs / 60_000)}
          </span>
        </p>
        {session.taskTitle && (
          <p className="truncate text-xs text-foreground/80">
            {session.taskTitle}
          </p>
        )}
      </div>
    </li>
  )
}
