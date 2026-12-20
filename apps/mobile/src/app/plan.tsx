import { Text } from '@/components/typography'
import { useEffect, useRef, useState } from 'react'
import { router } from 'expo-router'
import { View } from 'react-native'
import { format, parseISO } from 'date-fns'
import { useObservable, useValue } from '@legendapp/state/react'
import { useAction, useMutation } from 'convex/react'
import { Check, ChevronRight, RotateCcw, Sparkles } from 'lucide-react-native'
import { api } from '@todo/backend/convex/_generated/api'
import { fromNotes } from '@todo/backend/convex/planner/edit'
import { BLOCKS, PlanBlocks } from '@/components/plan/plan-blocks'
import { errorText, usePlan } from '@/components/plan/use-plan'
import type { Plan } from '@/components/plan/use-plan'
import { Button, Caption, Choice, Screen, Segmented } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/cn'
import { useLocalQuery } from '@/state/hooks'
import { Skeleton } from '@/components/paging'
import { planLists$ } from '@/state/plan'
import { showToast } from '@/state/ui'

const EVENING = ['18:00', '19:00', '20:00', '21:00', '22:00']
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Today's and tomorrow's 3-3-3 plans: draft, change and accept them, then follow the day. */
export default function PlanScreen() {
  const { overview, today, tomorrow } = usePlan()
  const saveSettings = useMutation(api.planner.mutations.saveSettings)
  const view$ = useObservable<'today' | 'tomorrow'>('tomorrow')
  const view = useValue(view$)
  const opened = useRef(false)
  const accepted = overview?.today?.status === 'accepted'

  // Open on today once it has an accepted plan; until then, on tomorrow.
  useEffect(() => {
    if (!overview || opened.current) return
    opened.current = true
    if (overview.today?.status === 'accepted') view$.set('today')
  }, [overview, view$])

  return (
    <Screen scene="air"
      back
      // Until the plan loads it is not yet known which day opens.
      title={!overview ? 'Plan' : view === 'today' ? 'Today' : 'Tomorrow'}
      subtitle="3-3-3 plan"
      toolbar={
        overview && (
          <Segmented
            value$={view$}
            options={[
              { value: 'today', label: 'Today' },
              { value: 'tomorrow', label: 'Tomorrow' },
            ]}
          />
        )
      }
    >
      {overview ? (
        <View className="gap-10">
          {view === 'today' ? (
            accepted && overview.today ? (
              <Today plan={overview.today} />
            ) : (
              <Draft
                key="today"
                label="Today"
                date={today}
                plan={overview.today}
              />
            )
          ) : (
            <Draft
              key="tomorrow"
              label="Tomorrow"
              date={tomorrow}
              plan={overview.tomorrow}
            />
          )}
          <View className="gap-3 border-t border-hairline pt-6">
            <Text className="text-[15px] font-sans-semibold text-foreground">
              Evening draft
            </Text>
            <Text className="text-sm leading-5 text-muted-foreground">
              Tomorrow’s draft arrives at this time each evening.
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {EVENING.map((time) => (
                <Choice
                  key={time}
                  label={time}
                  active={(overview.settings?.time ?? '20:00') === time}
                  onPress={() =>
                    void saveSettings({ time, timeZone: timeZone() }).catch(
                      (error: unknown) => showToast(errorText(error), 'error'),
                    )
                  }
                />
              ))}
            </View>
            {!overview.connected && (
              <Caption className="text-[12px] leading-5">
                To bring in ideas from brainstorming notes, open Notes and
                choose Connect To-do from your account menu.
              </Caption>
            )}
          </View>
        </View>
      ) : (
        <PlanSkeleton />
      )}
    </Screen>
  )
}

/** The plan's outline while it loads: a status line and the three blocks. */
function PlanSkeleton() {
  return (
    <View
      accessibilityLabel="Loading your plan"
      accessibilityRole="progressbar"
      className="gap-6"
    >
      <Skeleton width="60%" height={14} />
      {[0, 1, 2].map((block) => (
        <View
          key={block}
          className="gap-3 rounded-[24px] border border-hairline bg-card p-5"
        >
          <Skeleton width="40%" height={14} />
          <Skeleton width="85%" height={12} />
          <Skeleton width="70%" height={12} />
        </View>
      ))}
    </View>
  )
}

function Status({
  date,
  chip,
  tone = 'muted',
}: {
  date: string
  chip: string
  tone?: 'muted' | 'draft' | 'done'
}) {
  return (
    <View className="flex-row items-center gap-2">
      <Text className="text-[15px] text-muted-foreground">
        {format(parseISO(date), 'EEEE d MMMM')}
      </Text>
      <View
        className={cn(
          'rounded-full px-2.5 py-1',
          tone === 'draft' && 'bg-primary/15',
          tone === 'done' && 'bg-success/15',
          tone === 'muted' && 'bg-muted',
        )}
      >
        <Text
          className={cn(
            'text-[11px] font-sans-semibold',
            tone === 'draft' && 'text-primary',
            tone === 'done' && 'text-success',
            tone === 'muted' && 'text-muted-foreground',
          )}
        >
          {chip}
        </Text>
      </View>
    </View>
  )
}

/** A day without an accepted plan: draft it, change it, then accept it. */
function Draft({
  label,
  date,
  plan,
}: {
  label: 'Today' | 'Tomorrow'
  date: string
  plan: Plan | null
}) {
  const theme = useTheme()
  const planTomorrow = useAction(api.planner.actions.planTomorrow)
  const updateSlots = useMutation(api.planner.mutations.updateSlots)
  const discard = useMutation(api.planner.mutations.discard)
  const accept = useAction(api.planner.actions.accept)
  const chosen = useValue(planLists$)
  const [busy, setBusy] = useState<'drafting' | 'accepting' | null>(null)

  const run = async (
    kind: 'drafting' | 'accepting',
    task: () => Promise<unknown>,
  ) => {
    setBusy(kind)
    try {
      await task()
      return true
    } catch (error) {
      showToast(errorText(error), 'error')
      return false
    } finally {
      setBusy(null)
    }
  }

  if (!plan || plan.status === 'denied')
    return (
      <View className="gap-5">
        <Status date={date} chip={plan ? 'Discarded' : 'Not planned'} />
        <View className="gap-4 rounded-[24px] border border-hairline bg-card p-6">
          <View className="flex-row gap-2">
            {BLOCKS.map((block) => (
              <View key={block.slot} className="flex-1 flex-row gap-1">
                {[0, 1, 2].map((i) => (
                  <View
                    key={i}
                    className="h-2.5 flex-1 rounded-full"
                    style={{ backgroundColor: block.ink(theme), opacity: 0.25 }}
                  />
                ))}
              </View>
            ))}
          </View>
          <Text className="text-[19px] font-sans-semibold leading-6 text-foreground">
            {plan
              ? 'You discarded this draft.'
              : label === 'Today'
                ? 'Plan today from what’s open right now.'
                : 'Your draft for tomorrow arrives this evening.'}
          </Text>
          <Text className="text-sm leading-5 text-muted-foreground">
            One task for your first 3 hours, 3 important but urgent tasks, and 3
            maintenance tasks. Picked by priority, then due date, then whatever
            has waited longest.
          </Text>
          <Button
            icon={Sparkles}
            label={
              busy === 'drafting'
                ? 'Drafting…'
                : `Draft ${label.toLowerCase()} now`
            }
            disabled={!!busy}
            onPress={() => void run('drafting', () => planTomorrow({ date }))}
          />
        </View>
      </View>
    )

  const draft = plan.status === 'draft'
  const picked = new Set([...plan.deep, ...plan.important])
  const unlinked = [
    ...new Map(
      plan.candidates
        .filter(
          (c) =>
            picked.has(c.key) &&
            fromNotes(c.key) &&
            c.note &&
            !c.note.listId,
        )
        .map((c) => [c.note!.noteId, c.note!.noteTitle]),
    ),
  ]
  const ready = unlinked.every(([noteId]) => chosen[noteId])

  return (
    <View className="gap-6">
      <View className="gap-1.5">
        <Status
          date={date}
          chip={draft ? 'Draft' : 'Accepted'}
          tone={draft ? 'draft' : 'done'}
        />
        {draft && (
          <Text className="text-[13px] text-muted-foreground">
            From {plan.candidates.length} open tasks. Tap anything to change it.
          </Text>
        )}
      </View>
      <PlanBlocks
        plan={plan}
        editable
        onChange={(slots) =>
          void updateSlots({ planId: plan._id, ...slots }).catch(
            (error: unknown) => showToast(errorText(error), 'error'),
          )
        }
      />
      {draft && unlinked.length > 0 && (
        <View className="gap-2">
          <Text className="text-[15px] font-sans-semibold text-foreground">
            Where should these notes’ tasks go?
          </Text>
          {unlinked.map(([noteId, title]) => (
            <Button
              key={noteId}
              variant="outline"
              size="sm"
              icon={chosen[noteId] ? Check : ChevronRight}
              label={`${title || 'Untitled'}: ${chosen[noteId] ? 'list chosen' : 'choose a list'}`}
              onPress={() =>
                router.push({
                  pathname: '/plan-list',
                  params: { noteId, title },
                })
              }
            />
          ))}
        </View>
      )}
      {draft && (
        <View className="gap-2">
          <Button
            label={busy === 'accepting' ? 'Accepting…' : 'Accept plan'}
            icon={Check}
            disabled={!!busy || !ready}
            onPress={() =>
              void run('accepting', () =>
                accept({
                  planId: plan._id,
                  timeZone: timeZone(),
                  lists: unlinked.map(([noteId]) => ({
                    noteId,
                    listId: chosen[noteId],
                  })),
                }),
              ).then((ok) => {
                if (!ok) return
                planLists$.set({})
                showToast('Plan accepted')
              })
            }
          />
          <View className="flex-row gap-2">
            <Button
              className="flex-1"
              variant="ghost"
              size="sm"
              icon={RotateCcw}
              label={busy === 'drafting' ? 'Redrafting…' : 'Redraft'}
              disabled={!!busy}
              onPress={() => void run('drafting', () => planTomorrow({ date }))}
            />
            <Button
              className="flex-1"
              variant="ghost"
              size="sm"
              label="Discard"
              disabled={!!busy}
              onPress={() =>
                void discard({ planId: plan._id }).catch((error: unknown) =>
                  showToast(errorText(error), 'error'),
                )
              }
            />
          </View>
        </View>
      )}
    </View>
  )
}

function Today({ plan }: { plan: Plan }) {
  const updateSlots = useMutation(api.planner.mutations.updateSlots)
  const picked = new Set([...plan.deep, ...plan.important])
  const todoIds = plan.candidates
    .filter((c) => (c.todoId || c.subTaskId) && picked.has(c.key))
    .map((c) => (c.todoId ?? c.subTaskId)!)
  const done = useLocalQuery('getPlanProgress', {
    todoIds,
    habitIds: plan.rest,
    date: plan.date,
  })
  const total = todoIds.length + plan.rest.length
  const finished = Object.values(done).filter(Boolean).length
  const all = total > 0 && finished === total
  return (
    <View className="gap-6">
      <View className="gap-1.5">
        <Status
          date={plan.date}
          chip={all ? 'All done' : `${finished} of ${total} done`}
          tone={all ? 'done' : 'muted'}
        />
        <Text className="text-[13px] text-muted-foreground">
          Long-press a task to swap it out.
        </Text>
      </View>
      <PlanBlocks
        plan={plan}
        editable
        done={done}
        onChange={(slots) =>
          void updateSlots({ planId: plan._id, ...slots }).catch(
            (error: unknown) => showToast(errorText(error), 'error'),
          )
        }
      />
    </View>
  )
}
