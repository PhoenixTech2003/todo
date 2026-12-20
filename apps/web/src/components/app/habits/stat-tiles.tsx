import { Flame, Gauge, Sparkles, TrendingUp } from 'lucide-react'
import { getLevel } from './habit-helpers'
import type { Run } from './habit-helpers'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** The page's figures at a glance: run, week, XP and level. */
export function StatTiles({
  run,
  weeklyRate,
  weekCompletions,
  totalXP,
  totalDecay,
}: {
  run: Run
  weeklyRate: number
  weekCompletions: number
  totalXP: number
  totalDecay: number
}) {
  const level = getLevel(totalXP)
  const toNext = Math.max(0, level.xpNeeded - level.xpInLevel)
  return (
    <div className="habit-stats">
      <Tile
        icon={Flame}
        tone="text-orange-500"
        label="Current run"
        value={`${run.length} ${run.length === 1 ? 'day' : 'days'}`}
        note={`Best ${run.longest}d`}
      />
      <Tile
        icon={Gauge}
        tone="text-chart-3"
        label="Completion"
        value={`${weeklyRate}%`}
        note={
          weekCompletions === 1
            ? '1 check-in this week'
            : `${weekCompletions} check-ins this week`
        }
      />
      <Tile
        icon={Sparkles}
        tone="text-primary"
        label="XP"
        value={totalXP.toLocaleString()}
        note={
          totalDecay > 0 ? (
            <span className="text-destructive">
              {totalDecay.toLocaleString()} drained
            </span>
          ) : (
            'Nothing drained'
          )
        }
      />
      <Tile
        icon={TrendingUp}
        tone="text-primary"
        label={`Level ${level.level}`}
        value={level.title}
        note={`${toNext.toLocaleString()} XP to next`}
      >
        <progress
          className="day-progress mt-2 w-full"
          value={level.progress}
          max={100}
          aria-label={`Progress to level ${level.level + 1}`}
        />
      </Tile>
    </div>
  )
}

function Tile({
  icon: Icon,
  tone,
  label,
  value,
  note,
  children,
}: {
  icon: LucideIcon
  tone: string
  label: string
  value: string
  note: ReactNode
  children?: ReactNode
}) {
  return (
    <section className="journal-panel !px-5 !py-4">
      <h2 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <Icon size={15} className={tone} />
        {label}
      </h2>
      <p
        data-numeric
        className="mt-2 truncate text-2xl font-bold tracking-tight"
      >
        {value}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
      {children}
    </section>
  )
}
