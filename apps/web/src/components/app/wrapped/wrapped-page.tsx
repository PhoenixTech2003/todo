import { useState } from 'react'
import { useQuery } from 'convex/react'
import { useValue } from '@legendapp/state/react'
import { format, startOfDay } from 'date-fns'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { api } from '@todo/backend/convex/_generated/api'
import { TONES, nounOf, rangeLabel, storyCards } from '@todo/backend/convex/wrapped/cards'
import { Story } from './story'
import type { Tone, WrapLike } from '@todo/backend/convex/wrapped/cards'
import { BackButton } from '@/components/app/back-button'
import { Skeleton } from '@/components/ui/skeleton'
import { useReplica } from '@/state/provider'

const WEEK_TONES: Array<Tone> = ['tide', 'moss', 'plum', 'ink']

/** Finished weeks, months and years, and the ones in progress, each opening as a story. */
export function WrappedPage() {
  const store = useReplica()
  // Only the day matters: a clock that ticks every 30s would re-run the
  // query each tick and flash the tiles. Data changes still update them live.
  const now = startOfDay(useValue(store.clock$)).getTime()
  const today = format(now, 'yyyy-MM-dd')
  const week = useQuery(api.wrapped.queries.preview, { period: 'week', today, now })
  const month = useQuery(api.wrapped.queries.preview, { period: 'month', today, now })
  const year = useQuery(api.wrapped.queries.preview, { period: 'year', today, now })
  const wraps = useQuery(api.wrapped.queries.list, {})
  const { id } = useSearch({ from: '/(app)/wrapped/' })
  const linked = useQuery(api.wrapped.queries.get, id ? { wrapId: id } : 'skip')
  const navigate = useNavigate()
  const [open, setOpen] = useState<{ wrap: WrapLike; live: boolean } | null>(null)
  const showing = open ?? (linked ? { wrap: linked, live: false } : null)

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col p-4 sm:p-6">
      <div className="mb-8 flex items-center gap-3">
        <BackButton />
        <h2 className="text-sm font-semibold text-muted-foreground">Wrapped</h2>
      </div>
      <h3 className="text-4xl leading-none font-black tracking-[-0.04em] sm:text-5xl">
        How it went
      </h3>
      <p className="mt-3 max-w-[56ch] text-base text-muted-foreground">
        Every Monday and on the 1st at 09:00, last week and last month are
        wrapped up as a story of what you finished, kept up and planned. On
        1 January, so is the whole year.
      </p>

      <h4 className="mt-10 mb-3 text-[15px] font-semibold">In progress</h4>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { wrap: week, tone: 'ember' as const },
          { wrap: month, tone: 'gold' as const },
          { wrap: year, tone: 'tide' as const },
        ].map(({ wrap, tone }, i) =>
          wrap ? (
            <Tile
              key={wrap.period}
              wrap={wrap}
              tone={tone}
              title={`${wrap.period === 'week' ? 'This week' : nounOf(wrap)} so far`}
              onOpen={() => setOpen({ wrap, live: true })}
            />
          ) : (
            <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />
          ),
        )}
      </div>

      <h4 className="mt-10 mb-3 text-[15px] font-semibold">Finished</h4>
      {wraps === undefined ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Skeleton className="aspect-[4/5] rounded-2xl" />
          <Skeleton className="aspect-[4/5] rounded-2xl" />
        </div>
      ) : wraps.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {wraps.map((wrap, i) => (
            <Tile
              key={wrap._id}
              wrap={wrap}
              tone={
                wrap.period === 'year'
                  ? 'gold'
                  : wrap.period === 'month'
                    ? 'ember'
                    : WEEK_TONES[i % WEEK_TONES.length]
              }
              title={wrap.period === 'week' ? `Week of ${format(wrap.start, 'd MMM')}` : nounOf(wrap)}
              onOpen={() => setOpen({ wrap, live: false })}
            />
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-border p-6 text-sm text-muted-foreground">
          Your first wrap arrives next Monday at 09:00. Until then, open this
          week so far.
        </p>
      )}

      {showing && (
        <Story
          key={`${showing.wrap.period}-${showing.wrap.start}-${showing.live}`}
          cards={storyCards(showing.wrap, showing.live)}
          label={rangeLabel(showing.wrap)}
          seed={`${showing.wrap.period}-${showing.wrap.start}`}
          onClose={() => {
            setOpen(null)
            if (id) void navigate({ to: '/wrapped', search: {}, replace: true })
          }}
        />
      )}
    </div>
  )
}

function Tile({
  wrap,
  tone,
  title,
  onOpen,
}: {
  wrap: WrapLike
  tone: Tone
  title: string
  onOpen: () => void
}) {
  const { background, foreground } = TONES[tone]
  const { tasks, habits } = wrap.stats
  return (
    <button
      onClick={onOpen}
      className="group flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-2xl p-4 text-left shadow-elev-2 transition-transform duration-[var(--dur-2)] ease-[var(--ease-out)] hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:p-5"
      style={{ backgroundColor: background, color: foreground }}
    >
      <span>
        <span className="block text-[17px] leading-tight font-bold tracking-[-0.01em]">{title}</span>
        <span className="mt-1 block text-[13px] opacity-75">{rangeLabel(wrap)}</span>
      </span>
      <span>
        <span className="-ml-[0.04em] block text-[clamp(48px,7vw,72px)] leading-[0.85] font-black tracking-[-0.06em] tabular-nums">
          {tasks.completed}
        </span>
        <span className="mt-1 block text-[13px] font-medium opacity-80">
          {tasks.completed === 1 ? 'task' : 'tasks'} done, {habits.checkIns}{' '}
          {habits.checkIns === 1 ? 'check-in' : 'check-ins'}
        </span>
      </span>
    </button>
  )
}
