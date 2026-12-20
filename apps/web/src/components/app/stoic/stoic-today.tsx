import { Link } from '@tanstack/react-router'
import { ArrowUpRight, Check, Landmark, RotateCcw, Shuffle } from 'lucide-react'
import { GROUPS, KINDS, LEVELS } from '@todo/backend/convex/stoic/challenges'
import { useStoic, useStoicActions } from './use-stoic'
import type { StoicDay } from './use-stoic'
import './stoic.css'

export function StoicToday() {
  const { today, overview } = useStoic()
  return overview?.today ? (
    <Challenge
      day={overview.today}
      date={today}
      streak={overview.stats.streak}
      compact
    />
  ) : null
}

export function Challenge({
  day,
  date,
  streak,
  compact = false,
}: {
  day: StoicDay
  date: string
  streak: number
  compact?: boolean
}) {
  const actions = useStoicActions(date)
  const c = day.challenge
  if (!c) return null
  const group = GROUPS[c.group]
  return (
    <section
      className={compact ? 'temple temple-small' : 'temple'}
      aria-label="Today’s Stoic challenge"
    >
      <header>
        {compact ? (
          <Link to="/stoic">
            Stoic challenge
            <ArrowUpRight size={15} />
          </Link>
        ) : (
          <span>
            <Landmark size={18} />
            {group.title}
          </span>
        )}
      </header>
      <div className="temple-copy">
        <span>
          {KINDS[c.kind]} · {LEVELS[c.level]}
          {streak > 1 ? ' · ' + streak + ' days running' : ''}
        </span>
        <h2 className="font-inscription">{c.text}</h2>
        <p>{group.lesson}</p>
        <footer>
          {day.status === 'pending' ? (
            <>
              <button onClick={actions.done}>
                <Check size={16} />
                Done
              </button>
              <button onClick={actions.skip}>Skip</button>
              {!day.rerolled && (
                <button onClick={actions.reroll} title="Swap once a day">
                  <Shuffle size={15} />
                  Swap
                </button>
              )}
            </>
          ) : (
            <>
              <strong>{day.status === 'done' ? 'Completed' : 'Skipped'}</strong>
              <button onClick={actions.reopen}>
                <RotateCcw size={14} />
                Undo
              </button>
              {compact && (
                <Link to="/stoic">
                  {day.reviewed
                    ? 'Reviewed ' + (day.grade ?? '')
                    : 'Grade your day'}
                  <ArrowUpRight size={14} />
                </Link>
              )}
            </>
          )}
        </footer>
      </div>
    </section>
  )
}
