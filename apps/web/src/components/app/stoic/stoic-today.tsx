import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Check, Landmark, Shuffle } from 'lucide-react'
import { GROUPS, KINDS } from '@todo/backend/convex/stoic/challenges'
import { useStoic, useStoicActions } from './use-stoic'
import { Docket, DocketHeader, DocketRow } from '@/components/app/docket'
import { Button } from '@/components/ui/button'

/** The day's Stoic challenge, at the top of Today. */
export function StoicToday() {
  const { today, overview } = useStoic()
  const actions = useStoicActions(today)
  const day = overview?.today
  if (!overview || !day?.challenge) return null
  const { challenge } = day
  return (
    <Docket>
      <DocketHeader label="Stoic challenge">
        <Link
          to="/stoic"
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          {overview.stats.streak > 1 && <span data-numeric>{overview.stats.streak}-day streak ·</span>}
          Open
          <ArrowUpRight className="size-3.5" />
        </Link>
      </DocketHeader>
      <DocketRow>
        <Landmark className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="label-meta text-muted-foreground">
            {GROUPS[challenge.group].title} · {KINDS[challenge.kind]}
          </p>
          <p className={day.status === 'pending' ? 'text-sm' : 'text-sm text-muted-foreground line-through'}>
            {challenge.text}
          </p>
          {day.status === 'pending' ? (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={actions.done}>
                <Check />
                Done
              </Button>
              <Button size="sm" variant="outline" onClick={actions.skip}>
                Skip
              </Button>
              {!day.rerolled && (
                <Button size="sm" variant="ghost" onClick={actions.reroll}>
                  <Shuffle />
                  Swap
                </Button>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {day.status === 'done' ? 'Done.' : 'Skipped.'}{' '}
              {day.reviewed ? (
                `Graded ${day.grade ?? ''}.`
              ) : (
                <Link to="/stoic" className="text-primary hover:underline">
                  Grade your day
                </Link>
              )}
            </p>
          )}
        </div>
      </DocketRow>
    </Docket>
  )
}
