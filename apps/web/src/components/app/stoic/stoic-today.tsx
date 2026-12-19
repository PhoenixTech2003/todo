import { Link } from '@tanstack/react-router'
import { Landmark } from 'lucide-react'
import { GROUPS, KINDS, TABLET } from '@todo/backend/convex/stoic/challenges'
import { useStoic, useStoicActions } from './use-stoic'
import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * The day's Stoic challenge, at the top of Today: not another paper docket
 * but a bronze tablet, its challenge set in inscriptional capitals.
 */
export function StoicToday() {
  const { today, overview } = useStoic()
  const actions = useStoicActions(today)
  const day = overview?.today
  if (!overview || !day?.challenge) return null
  const { challenge } = day
  const pending = day.status === 'pending'
  const streak = overview.stats.streak
  return (
    <section
      aria-label="Today’s Stoic challenge"
      style={tabletStyle}
      className="relative overflow-hidden rounded-xl bg-[var(--patina)] p-1.5 text-[var(--stone)] shadow-elev-2"
    >
      {/* The cast frame: a brass rule set in from the tablet's edge. */}
      <div className="rounded-lg border border-[color-mix(in_srgb,var(--brass)_55%,transparent)] px-5 py-5 sm:px-7 sm:py-6">
        <header className="flex items-center gap-3 text-sm">
          <Landmark className="size-4 text-[var(--brass)]" aria-hidden />
          <Link
            to="/stoic"
            className="font-inscription text-[var(--brass)] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--brass)]"
          >
            Stoic challenge
          </Link>
          <span className="ml-auto text-[var(--faded)]">{KINDS[challenge.kind]}</span>
        </header>

        <p
          className={cn(
            'font-inscription mt-4 max-w-[38ch] text-[1.375rem] leading-[1.35] tracking-[0.01em] sm:text-[1.625rem]',
            !pending && 'text-[var(--faded)] line-through decoration-[var(--brass)] decoration-1',
          )}
        >
          {challenge.text}
        </p>
        <p className="mt-3 max-w-[60ch] text-sm text-[var(--faded)]">{GROUPS[challenge.group].lesson}</p>

        <footer className="mt-5 flex flex-wrap items-center gap-2">
          {pending ? (
            <>
              <TabletButton tone="brass" onClick={actions.done}>
                Done
              </TabletButton>
              <TabletButton tone="stone" onClick={actions.skip}>
                Skip
              </TabletButton>
              {!day.rerolled && (
                <TabletButton tone="plain" onClick={actions.reroll}>
                  Swap for another
                </TabletButton>
              )}
            </>
          ) : (
            <p className="text-sm">
              {day.status === 'done' ? 'Passed.' : 'Skipped.'}{' '}
              {day.reviewed ? (
                <span className="text-[var(--faded)]">Graded {day.grade ?? ''}.</span>
              ) : (
                <Link to="/stoic" className="text-[var(--brass)] underline underline-offset-4">
                  Grade your day
                </Link>
              )}
            </p>
          )}
          {streak > 1 && (
            <span className="ml-auto text-sm text-[var(--faded)]">{streak} days running</span>
          )}
        </footer>
      </div>
    </section>
  )
}

const tabletStyle = {
  '--patina': TABLET.patina,
  '--patina-light': TABLET.patinaLight,
  '--brass': TABLET.brass,
  '--stone': TABLET.stone,
  '--faded': TABLET.faded,
} as CSSProperties

function TabletButton({
  tone,
  onClick,
  children,
}: {
  tone: 'brass' | 'stone' | 'plain'
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'h-9 rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brass)]',
        tone === 'brass' && 'bg-[var(--brass)] text-[var(--patina)] hover:bg-[color-mix(in_srgb,var(--brass)_88%,white)]',
        tone === 'stone' && 'border border-[color-mix(in_srgb,var(--stone)_35%,transparent)] hover:bg-[var(--patina-light)]',
        tone === 'plain' && 'text-[var(--faded)] hover:text-[var(--stone)]',
      )}
    >
      {children}
    </button>
  )
}
