import { useState } from 'react'
import { useMutation } from 'convex/react'
import { format, parseISO } from 'date-fns'
import { toast } from 'sonner'
import { Check, RotateCcw, Shuffle } from 'lucide-react'
import { api } from '@todo/backend/convex/_generated/api'
import {
  CHALLENGES,
  GRADES,
  GROUPS,
  KINDS,
  LEVELS,
} from '@todo/backend/convex/stoic/challenges'
import { errorText, useStoic, useStoicActions } from './use-stoic'
import type { ChallengeGroup, Grade } from '@todo/backend/convex/stoic/challenges'
import type { StoicDay, StoicOverview } from './use-stoic'
import { BackButton } from '@/components/app/back-button'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

/** The day's Stoic challenge, its evening review, the history and the library. */
export function StoicPage() {
  const { today, overview } = useStoic()
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-12 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <BackButton />
        <h2 className="text-sm font-semibold text-muted-foreground">Stoic challenge</h2>
      </div>
      {overview === undefined || (overview && !overview.today) ? (
        <div className="flex flex-col gap-6">
          <Skeleton className="h-4 w-48 rounded" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : overview === null ? null : (
        <>
          <Today day={overview.today!} date={today} />
          <Review key={today} day={overview.today!} date={today} />
          <Stats stats={overview.stats} />
          <History days={overview.history} />
          <Settings overview={overview} />
          <Library disabled={overview.settings?.disabled ?? []} />
        </>
      )}
    </div>
  )
}

function Today({ day, date }: { day: StoicDay; date: string }) {
  const actions = useStoicActions(date)
  const challenge = day.challenge
  if (!challenge) return null
  const group = GROUPS[challenge.group]
  return (
    <section className="flex flex-col gap-5">
      <p className="label-meta text-muted-foreground">
        {format(parseISO(date), 'EEEE d MMMM')} · {group.title} · {KINDS[challenge.kind]} ·{' '}
        {LEVELS[challenge.level]}
      </p>
      <h3
        className={cn(
          'font-inscription max-w-[30ch] text-3xl leading-[1.25] sm:text-4xl',
          day.status !== 'pending' && 'text-muted-foreground',
        )}
      >
        {challenge.text}
      </h3>
      <p className="text-sm text-muted-foreground italic">{group.lesson}</p>
      <div className="flex flex-wrap items-center gap-2">
        {day.status === 'pending' ? (
          <>
            <Button onClick={actions.done}>
              <Check />
              Done
            </Button>
            <Button variant="outline" onClick={actions.skip}>
              Skip
            </Button>
            <Button variant="ghost" disabled={day.rerolled} onClick={actions.reroll}>
              <Shuffle />
              {day.rerolled ? 'Swapped today' : 'Swap (1 left)'}
            </Button>
          </>
        ) : (
          <>
            <span className="rounded-full bg-surface-sunken px-3 py-1 text-sm font-medium">
              {day.status === 'done' ? 'Done' : 'Skipped'}
            </span>
            <Button variant="ghost" size="sm" onClick={actions.reopen}>
              <RotateCcw />
              Undo
            </Button>
          </>
        )}
      </div>
    </section>
  )
}

/** The book's setback journal: grade the day, and write down what set you back. */
function Review({ day, date }: { day: StoicDay; date: string }) {
  const save = useMutation(api.stoic.mutations.review)
  const [grade, setGrade] = useState<Grade | null>(day.grade)
  const [journal, setJournal] = useState(day.journal ?? '')
  const changed = grade !== day.grade || journal.trim() !== (day.journal ?? '')
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-hairline bg-card p-5 shadow-elev-1">
      <div>
        <h3 className="font-semibold">Evening review</h3>
        <p className="text-sm text-muted-foreground">
          How calmly, and how cleverly, did you meet today’s setbacks? Staying calm earns a B; welcoming
          them earns an A.
        </p>
      </div>
      <div role="radiogroup" aria-label="Grade" className="flex gap-2">
        {GRADES.map((g) => (
          <button
            key={g}
            role="radio"
            aria-checked={grade === g}
            onClick={() => setGrade(grade === g ? null : g)}
            className={cn(
              'size-10 rounded-lg border font-mono text-sm font-bold transition-colors',
              grade === g
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-hairline-strong bg-card hover:bg-accent',
            )}
          >
            {g}
          </button>
        ))}
      </div>
      <Textarea
        value={journal}
        onChange={(event) => setJournal(event.target.value)}
        placeholder="What set you back today, where did it come from, and how did you respond?"
        rows={4}
      />
      <div className="flex items-center gap-3">
        <Button
          disabled={!changed && day.reviewed}
          onClick={() =>
            save({ date, journal, ...(grade && { grade }) })
              .then(() => toast.success('Review saved'))
              .catch((error: unknown) => toast.error(errorText(error)))
          }
        >
          Save review
        </Button>
        {day.reviewed && !changed && (
          <span className="text-sm text-muted-foreground">Saved</span>
        )}
      </div>
    </section>
  )
}

function Stats({ stats }: { stats: StoicOverview['stats'] }) {
  const items = [
    { label: 'Streak', value: `${stats.streak} ${stats.streak === 1 ? 'day' : 'days'}` },
    { label: 'Done, last 60 days', value: String(stats.done) },
    { label: 'Average grade', value: stats.average ?? '–' },
    { label: 'Left this round', value: `${stats.left} of ${stats.enabled}` },
  ]
  return (
    <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-xl border border-hairline bg-card p-4">
          <p className="label-meta text-muted-foreground">{item.label}</p>
          <p data-numeric className="mt-1 text-2xl font-bold">
            {item.value}
          </p>
        </div>
      ))}
    </section>
  )
}

function History({ days }: { days: StoicOverview['history'] }) {
  if (!days.length) return null
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-semibold">Past tests</h3>
      <ul className="divide-y divide-hairline rounded-xl border border-hairline bg-card">
        {days.map((day) => (
          <li key={day.date} className="flex items-start gap-4 px-4 py-3 text-sm">
            <span className="w-20 shrink-0 font-mono text-xs text-muted-foreground">
              {format(parseISO(day.date), 'EEE d MMM')}
            </span>
            <div className="min-w-0 flex-1">
              <p className={cn(day.status === 'skipped' && 'text-muted-foreground line-through')}>
                {day.challenge?.text ?? 'A challenge that was removed'}
              </p>
              {day.journal && (
                <p className="mt-1 text-xs whitespace-pre-wrap text-muted-foreground">{day.journal}</p>
              )}
            </div>
            <span className="w-14 shrink-0 text-right text-xs text-muted-foreground">
              {day.status === 'done' ? 'Done' : day.status === 'skipped' ? 'Skipped' : 'Missed'}
            </span>
            <span className="w-5 shrink-0 text-right font-mono font-bold">{day.grade ?? ''}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Settings({ overview }: { overview: StoicOverview }) {
  const save = useMutation(api.stoic.mutations.saveTimes)
  const settings = overview.settings
  const field = (key: 'morning' | 'evening', label: string, fallback: string) => (
    <label className="flex flex-wrap items-center gap-2">
      {label}
      <Input
        type="time"
        // Keyed so a change from another device replaces what's shown.
        key={settings?.[key]}
        defaultValue={settings?.[key] ?? fallback}
        className="h-8 w-28 font-mono text-xs"
        onBlur={(event) => {
          const time = event.target.value
          if (!time || time === settings?.[key]) return
          void save({ [key]: time })
            .then(() => toast.success(`Saved: ${time}`))
            .catch(() => toast.error('Choose a time like 07:00'))
        }}
      />
    </label>
  )
  return (
    <section className="flex flex-col gap-2 border-t border-hairline pt-5 text-sm text-muted-foreground">
      {field('morning', 'The day’s challenge arrives at', '07:00')}
      {field('evening', 'The nudge to grade your day arrives at', '21:00')}
    </section>
  )
}

/** Every challenge by lesson, each one switchable out of the draw. */
function Library({ disabled }: { disabled: Array<string> }) {
  const setEnabled = useMutation(api.stoic.mutations.setEnabled)
  const off = new Set(disabled)
  const groups = Object.keys(GROUPS) as Array<ChallengeGroup>
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="font-semibold">Library</h3>
        <p className="text-sm text-muted-foreground">
          {CHALLENGES.length - off.size} of {CHALLENGES.length} challenges are in the draw. None repeats until all
          of them have come up.
        </p>
      </div>
      {groups.map((group) => (
        <details key={group} className="rounded-xl border border-hairline bg-card">
          <summary className="cursor-pointer px-4 py-3">
            <span className="font-medium">{GROUPS[group].title}</span>{' '}
            <span className="text-sm text-muted-foreground">— {GROUPS[group].lesson}</span>
          </summary>
          <ul className="divide-y divide-hairline border-t border-hairline">
            {CHALLENGES.filter((c) => c.group === group).map((c) => (
              <li key={c.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className={cn(off.has(c.id) && 'text-muted-foreground')}>{c.text}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {KINDS[c.kind]} · {LEVELS[c.level]}
                  </p>
                </div>
                <Switch
                  checked={!off.has(c.id)}
                  aria-label={off.has(c.id) ? 'Add to the draw' : 'Leave out of the draw'}
                  onCheckedChange={(enabled) =>
                    void setEnabled({ challengeId: c.id, enabled }).catch((error: unknown) =>
                      toast.error(errorText(error)),
                    )
                  }
                />
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}
