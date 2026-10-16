import { useState } from 'react'
import { useAction, useMutation, useQuery } from 'convex/react'
import { useValue } from '@legendapp/state/react'
import { addDays, format, parseISO } from 'date-fns'
import { toast } from 'sonner'
import { Check, RotateCcw } from 'lucide-react'
import { api } from '@todo/backend/convex/_generated/api'
import { AcceptDialog, unlinkedNotes } from './accept-dialog'
import { PlanBlocks } from './plan-blocks'
import { PlanTime } from './plan-time'
import type { Plan } from './plan-blocks'
import { BackButton } from '@/components/app/back-button'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const message = (error: unknown) =>
  error instanceof Error
    ? (error as Error & { data?: unknown }).data?.toString() ?? error.message
    : 'Please try again.'

/** Tomorrow's 3-3-3 draft to review, and today's plan as the day goes. */
export function PlanPage() {
  const store = useReplica()
  // The replica's clock ticks every 30s, so the page rolls over at midnight.
  const now = new Date(useValue(store.clock$))
  const today = format(now, 'yyyy-MM-dd')
  const tomorrow = format(addDays(now, 1), 'yyyy-MM-dd')
  const overview = useQuery(api.planner.queries.overview, { today, tomorrow })

  return (
    <div className="flex flex-col p-4 sm:p-6">
      <header className="mb-6 flex items-start gap-4">
        <BackButton />
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Plan</h2>
          <p className="mt-1 max-w-prose text-sm text-muted-foreground">
            Three hours of deep work, three important tasks, then three habits
            to rest and keep things running. Picked by priority, then due date,
            then whatever has waited longest.
          </p>
        </div>
      </header>

      {overview === undefined ? (
        <Skeleton className="h-96 w-full max-w-3xl rounded-lg" />
      ) : overview === null ? null : (
        <div className="flex max-w-3xl flex-col gap-10 pb-10">
          <Tomorrow date={tomorrow} plan={overview.tomorrow} />
          {overview.today && <Today plan={overview.today} />}
          <footer className="flex flex-col gap-2 border-t border-hairline pt-4 text-sm text-muted-foreground">
            <PlanTime settings={overview.settings} />
            {!overview.connected && (
              <p>
                Connect To-do from the Notes app to bring your brainstorming
                notes into the plan.
              </p>
            )}
          </footer>
        </div>
      )}
    </div>
  )
}

function DayHeading({
  label,
  date,
  status,
  children,
}: {
  label: string
  date: string
  status?: string
  children?: React.ReactNode
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h3 className="text-3xl leading-none font-bold tracking-[-0.03em] sm:text-4xl">
          {label}
        </h3>
        <p className="mt-2 font-mono text-[11px] text-muted-foreground">
          <time dateTime={date}>{format(parseISO(date), 'EEEE d MMMM')}</time>
          {status && (
            <>
              <span className="mx-2 text-muted-foreground/30">/</span>
              {status}
            </>
          )}
        </p>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  )
}

function Tomorrow({ date, plan }: { date: string; plan: Plan | null }) {
  const planTomorrow = useAction(api.planner.actions.planTomorrow)
  const updateSlots = useMutation(api.planner.mutations.updateSlots)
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
        description: 'Tomorrow’s tasks are due tomorrow and waiting in Today.',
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
        <DayHeading
          label="Tomorrow"
          date={date}
          status={plan ? 'draft discarded' : 'no draft yet'}
        />
        <div className="rounded-lg border border-dashed border-hairline-strong px-5 py-8">
          <p className="max-w-prose text-[15px] leading-relaxed">
            {plan
              ? 'You discarded tonight’s draft. Draft it again whenever you’re ready.'
              : 'Your draft arrives in the evening. Draft it now to see what tomorrow looks like.'}
          </p>
          <Button className="mt-4" disabled={drafting} onClick={() => void draft()}>
            {drafting ? 'Drafting…' : 'Plan tomorrow'}
          </Button>
        </div>
      </section>
    )

  const draftPlan = plan.status === 'draft'
  const unlinked = unlinkedNotes(plan)
  return (
    <section>
      <DayHeading
        label="Tomorrow"
        date={date}
        status={
          draftPlan
            ? `draft from ${format(plan.generatedAt, 'HH:mm')}, ${plan.candidates.length} tasks considered`
            : 'accepted'
        }
      >
        {draftPlan && (
          <>
            <Button
              variant="ghost"
              size="sm"
              disabled={drafting}
              onClick={() => void draft()}
              title="Draft again from your current tasks"
            >
              <RotateCcw />
              Redraft
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void discard({ planId: plan._id }).catch((error: unknown) =>
                  toast.error(message(error)),
                )
              }
            >
              Discard
            </Button>
            <Button
              size="sm"
              disabled={accepting}
              onClick={() => (unlinked.length ? setAsking(true) : void acceptPlan([]))}
            >
              <Check />
              {accepting ? 'Accepting…' : 'Accept plan'}
            </Button>
          </>
        )}
      </DayHeading>
      <PlanBlocks
        plan={plan}
        editable={draftPlan}
        onChange={(slots) =>
          void updateSlots({ planId: plan._id, ...slots }).catch((error: unknown) =>
            toast.error(message(error)),
          )
        }
      />
      <AcceptDialog
        open={asking}
        onOpenChange={setAsking}
        notes={unlinked}
        accepting={accepting}
        onAccept={(lists) => void acceptPlan(lists)}
      />
    </section>
  )
}

function Today({ plan }: { plan: Plan }) {
  const todoIds = plan.candidates
    .filter((c) => c.todoId && [...plan.deep, ...plan.important].includes(c.key))
    .map((c) => c.todoId!)
  const done = useLocalQuery('getPlanProgress', {
    todoIds,
    habitIds: plan.rest,
    date: plan.date,
  })
  const total = todoIds.length + plan.rest.length
  const finished = Object.values(done).filter(Boolean).length
  return (
    <section>
      <DayHeading label="Today" date={plan.date} status={`${finished} of ${total} done`} />
      <PlanBlocks plan={plan} editable={false} done={done} />
    </section>
  )
}
