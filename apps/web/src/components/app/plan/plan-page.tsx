import { useState } from 'react'
import { useAction, useMutation, useQuery } from 'convex/react'
import { useValue } from '@legendapp/state/react'
import { addDays, format, parseISO } from 'date-fns'
import { toast } from 'sonner'
import { Check, RotateCcw, Sparkles } from 'lucide-react'
import { api } from '@todo/backend/convex/_generated/api'
import { fromNotes, unlinkedNotes } from '@todo/backend/convex/planner/edit'
import { AcceptDialog } from './accept-dialog'
import { BLOCKS, PlanBlocks } from './plan-blocks'
import { PlanTime } from './plan-time'
import type { Slots } from '@todo/backend/convex/planner/edit'
import type { Plan } from './plan-blocks'
import { BackButton } from '@/components/app/back-button'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import { cn } from '@/lib/utils'

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const message = (error: unknown) =>
  error instanceof Error
    ? ((error as Error & { data?: unknown }).data?.toString() ?? error.message)
    : 'Please try again.'

/** Today's and tomorrow's 3-3-3 plans: draft, change and accept them, then follow the day. */
export function PlanPage() {
  const store = useReplica()
  // The replica's clock ticks every 30s, so the page rolls over at midnight.
  const now = new Date(useValue(store.clock$))
  const today = format(now, 'yyyy-MM-dd')
  const tomorrow = format(addDays(now, 1), 'yyyy-MM-dd')
  const overview = useQuery(api.planner.queries.overview, { today, tomorrow })
  const [view, setView] = useState<'today' | 'tomorrow' | null>(null)
  // Open on today once it has an accepted plan; until then, on tomorrow.
  const showing =
    view ?? (overview?.today?.status === 'accepted' ? 'today' : 'tomorrow')

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col p-4 sm:p-6">
      <div className="mb-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BackButton />
          <h2 className="text-sm font-semibold text-muted-foreground">3-3-3 plan</h2>
        </div>
        {overview && (
          <div role="tablist" className="flex rounded-lg bg-surface-sunken p-1 text-sm">
            {(['today', 'tomorrow'] as const).map((day) => (
              <button
                key={day}
                role="tab"
                aria-selected={showing === day}
                onClick={() => setView(day)}
                className={cn(
                  'rounded-md px-3 py-1 font-medium capitalize transition-colors',
                  showing === day
                    ? 'bg-card text-foreground shadow-elev-1'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {day}
              </button>
            ))}
          </div>
        )}
      </div>

      {overview === undefined ? (
        <div className="flex flex-col gap-6">
          <Skeleton className="h-12 w-64 rounded-lg" />
          <Skeleton className="h-3 w-full rounded-full" />
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : overview === null ? null : (
        <>
          {showing === 'today' ? (
            overview.today?.status === 'accepted' ? (
              <Today plan={overview.today} />
            ) : (
              <Draft key="today" label="Today" date={today} plan={overview.today} />
            )
          ) : (
            <Draft key="tomorrow" label="Tomorrow" date={tomorrow} plan={overview.tomorrow} />
          )}
          <footer className="mt-12 flex flex-col gap-2 border-t border-hairline pt-5 text-sm text-muted-foreground">
            <PlanTime settings={overview.settings} />
            {!overview.connected && (
              <p>
                To bring in ideas from brainstorming notes, open Notes and choose
                Connect To-do from your account menu.
              </p>
            )}
          </footer>
        </>
      )}
    </div>
  )
}

function DayTitle({
  label,
  date,
  chip,
  tone = 'muted',
}: {
  label: string
  date: string
  chip: string
  tone?: 'muted' | 'draft' | 'done'
}) {
  return (
    <div className="mb-6">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-4xl leading-none font-black tracking-[-0.04em] sm:text-5xl">
          {label}
        </h3>
        <span
          className={cn(
            'rounded-full px-2.5 py-1 text-xs font-semibold',
            tone === 'draft' && 'bg-primary/12 text-primary',
            tone === 'done' && 'bg-chart-3/12 text-chart-3',
            tone === 'muted' && 'bg-surface-sunken text-muted-foreground',
          )}
        >
          {chip}
        </span>
      </div>
      <p className="mt-2 text-base text-muted-foreground">
        {format(parseISO(date), 'EEEE d MMMM')}
      </p>
    </div>
  )
}

/** A day without an accepted plan: draft it, change it, then accept it. */
/**
 * Saves a plan's slots. Notes' tasks picked for an accepted plan move into
 * To-do as they join it, after asking for the list of a note that has none.
 */
function useSaveSlots(plan: Plan | null) {
  const updateSlots = useMutation(api.planner.mutations.updateSlots)
  const updateAccepted = useAction(api.planner.actions.updateAccepted)
  const [pending, setPending] = useState<Slots | null>(null)
  const [saving, setSaving] = useState(false)
  const fail = (error: unknown) => toast.error(message(error))
  const tasksOf = (slots: Slots) => [...slots.deep, ...slots.important]

  async function withNotes(slots: Slots, lists: Array<{ noteId: string; listId: string }>) {
    if (!plan) return
    setSaving(true)
    try {
      await updateAccepted({ planId: plan._id, timeZone: timeZone(), ...slots, lists })
      setPending(null)
    } catch (error) {
      fail(error)
    } finally {
      setSaving(false)
    }
  }

  function save(slots: Slots) {
    if (!plan) return
    if (plan.status !== 'accepted' || !tasksOf(slots).some(fromNotes))
      return void updateSlots({ planId: plan._id, ...slots }).catch(fail)
    if (unlinkedNotes(plan, tasksOf(slots)).length) setPending(slots)
    else void withNotes(slots, [])
  }

  const dialog = plan && (
    <AcceptDialog
      open={!!pending}
      onOpenChange={(open) => !open && setPending(null)}
      notes={pending ? unlinkedNotes(plan, tasksOf(pending)) : []}
      accepting={saving}
      onAccept={(lists) => pending && void withNotes(pending, lists)}
      confirm="Add to plan"
      confirming="Adding…"
    />
  )
  return { save, dialog }
}

function Draft({
  label,
  date,
  plan,
}: {
  label: 'Today' | 'Tomorrow'
  date: string
  plan: Plan | null
}) {
  const day = label.toLowerCase()
  const planTomorrow = useAction(api.planner.actions.planTomorrow)
  const slots = useSaveSlots(plan)
  const discard = useMutation(api.planner.mutations.discard)
  const accept = useAction(api.planner.actions.accept)
  const [drafting, setDrafting] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [asking, setAsking] = useState(false)

  async function draft() {
    setDrafting(true)
    try {
      await planTomorrow({ date })
    } catch (error) {
      toast.error(message(error))
    } finally {
      setDrafting(false)
    }
  }

  async function acceptPlan(lists: Array<{ noteId: string; listId: string }>) {
    if (!plan) return
    setAccepting(true)
    try {
      await accept({ planId: plan._id, timeZone: timeZone(), lists })
      setAsking(false)
      toast.success('Plan accepted', {
        description: `${label}’s tasks are now due ${day}.`,
      })
    } catch (error) {
      toast.error(message(error))
    } finally {
      setAccepting(false)
    }
  }

  if (!plan || plan.status === 'denied')
    return (
      <section>
        <DayTitle label={label} date={date} chip={plan ? 'Discarded' : 'Not planned'} />
        <div className="rounded-2xl border border-hairline bg-card p-6 shadow-elev-2 sm:p-8">
          <div className="mb-6 flex gap-2" aria-hidden="true">
            {BLOCKS.map((block) => (
              <div key={block.slot} className="flex flex-1 gap-1">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-2.5 flex-1 rounded-full"
                    style={{ background: `color-mix(in srgb, ${block.ink} 22%, transparent)` }}
                  />
                ))}
              </div>
            ))}
          </div>
          <p className="max-w-md text-lg leading-snug font-semibold">
            {plan
              ? 'You discarded this draft.'
              : label === 'Today'
                ? 'Plan today from what’s open right now.'
                : 'Your draft for tomorrow arrives this evening.'}
          </p>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            One task for your first 3 hours, 3 important but urgent tasks, and
            3 maintenance tasks. Picked by priority, then due date, then
            whatever has waited longest.
          </p>
          <Button className="mt-6" disabled={drafting} onClick={() => void draft()}>
            <Sparkles />
            {drafting ? 'Drafting…' : `Draft ${day} now`}
          </Button>
        </div>
      </section>
    )

  const isDraft = plan.status === 'draft'
  const unlinked = unlinkedNotes(plan, [...plan.deep, ...plan.important])
  return (
    <section>
      <DayTitle
        label={label}
        date={date}
        chip={isDraft ? 'Draft' : 'Accepted'}
        tone={isDraft ? 'draft' : 'done'}
      />
      {isDraft && (
        <p className="-mt-3 mb-6 text-sm text-muted-foreground">
          Drafted at {format(plan.generatedAt, 'HH:mm')} from{' '}
          {plan.candidates.length} open tasks. Change anything, then accept it.
        </p>
      )}
      <PlanBlocks
        plan={plan}
        editable
        onChange={slots.save}
      />
      {isDraft && (
        <div className="sticky bottom-0 z-10 -mx-4 mt-10 flex items-center justify-between gap-3 border-t border-hairline bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-4 sm:shadow-elev-3">
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={drafting}
              onClick={() => void draft()}
            >
              <RotateCcw />
              {drafting ? 'Redrafting…' : 'Redraft'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                void discard({ planId: plan._id }).catch((error: unknown) =>
                  toast.error(message(error)),
                )
              }
            >
              Discard
            </Button>
          </div>
          <Button
            disabled={accepting}
            onClick={() => (unlinked.length ? setAsking(true) : void acceptPlan([]))}
          >
            <Check />
            {accepting ? 'Accepting…' : 'Accept plan'}
          </Button>
        </div>
      )}
      <AcceptDialog
        open={asking}
        onOpenChange={setAsking}
        notes={unlinked}
        accepting={accepting}
        onAccept={(lists) => void acceptPlan(lists)}
      />
      {slots.dialog}
    </section>
  )
}

function Today({ plan }: { plan: Plan }) {
  const slots = useSaveSlots(plan)
  const todoIds = plan.candidates
    .filter(
      (c) =>
        (c.todoId || c.subTaskId) &&
        [...plan.deep, ...plan.important].includes(c.key),
    )
    .map((c) => (c.todoId ?? c.subTaskId)!)
  const done = useLocalQuery('getPlanProgress', {
    todoIds,
    habitIds: plan.rest,
    date: plan.date,
  })
  const total = todoIds.length + plan.rest.length
  const finished = Object.values(done).filter(Boolean).length
  return (
    <section>
      <DayTitle
        label="Today"
        date={plan.date}
        chip={finished === total && total > 0 ? 'All done' : `${finished} of ${total} done`}
        tone={finished === total && total > 0 ? 'done' : 'muted'}
      />
      <PlanBlocks
        plan={plan}
        editable
        done={done}
        onChange={slots.save}
      />
      {slots.dialog}
    </section>
  )
}
