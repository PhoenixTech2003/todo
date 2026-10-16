import { Text } from '@/components/typography'
import { useState } from 'react'
import { router } from 'expo-router'
import { View } from 'react-native'
import { format, parseISO } from 'date-fns'
import { useValue } from '@legendapp/state/react'
import { useAction, useMutation } from 'convex/react'
import { Check, RotateCcw } from 'lucide-react-native'
import { api } from '@todo/backend/convex/_generated/api'
import { PlanBlocks } from '@/components/plan/plan-blocks'
import { errorText, usePlan } from '@/components/plan/use-plan'
import type { Plan } from '@/components/plan/use-plan'
import { Button, Caption, Choice, Docket, DocketHeader, Screen } from '@/components/ui'
import { useLocalQuery } from '@/state/hooks'
import { planLists$ } from '@/state/plan'
import { showToast } from '@/state/ui'

const EVENING = ['18:00', '19:00', '20:00', '21:00', '22:00']
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Tomorrow's 3-3-3 draft to review, and today's plan as the day goes. */
export default function PlanScreen() {
  const { overview, tomorrow } = usePlan()
  const saveSettings = useMutation(api.planner.mutations.saveSettings)

  return (
    <Screen back title="Plan" subtitle="Deep work, then important tasks, then rest">
      {overview ? (
        <>
          <Tomorrow date={tomorrow} plan={overview.tomorrow} />
          {overview.today && <Today plan={overview.today} />}
          <Docket>
            <DocketHeader label="Evening draft" />
            <View className="gap-3 px-5 pb-5">
              <Text className="text-sm leading-5 text-muted-foreground">
                Tomorrow’s draft arrives at this time each evening, ranked by
                priority, then due date, then whatever has waited longest.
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
                <Caption>
                  Connect To-do from the Notes app to bring brainstorming
                  notes into the plan.
                </Caption>
              )}
            </View>
          </Docket>
        </>
      ) : null}
    </Screen>
  )
}

function Heading({ label, date, status }: { label: string; date: string; status: string }) {
  return (
    <View className="gap-1">
      <Text className="text-[30px] font-sans-semibold tracking-[-1px] text-foreground">
        {label}
      </Text>
      <Caption>
        {format(parseISO(date), 'EEEE d MMMM')} / {status}
      </Caption>
    </View>
  )
}

function Tomorrow({ date, plan }: { date: string; plan: Plan | null }) {
  const planTomorrow = useAction(api.planner.actions.planTomorrow)
  const updateSlots = useMutation(api.planner.mutations.updateSlots)
  const discard = useMutation(api.planner.mutations.discard)
  const accept = useAction(api.planner.actions.accept)
  const chosen = useValue(planLists$)
  const [busy, setBusy] = useState<'drafting' | 'accepting' | null>(null)

  const run = async (kind: 'drafting' | 'accepting', task: () => Promise<unknown>) => {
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
      <View className="gap-4">
        <Heading label="Tomorrow" date={date} status={plan ? 'draft discarded' : 'no draft yet'} />
        <Text className="text-[15px] leading-6 text-muted-foreground">
          {plan
            ? 'You discarded tonight’s draft. Draft it again whenever you’re ready.'
            : 'Your draft arrives in the evening. Draft it now to see what tomorrow looks like.'}
        </Text>
        <Button
          label={busy === 'drafting' ? 'Drafting…' : 'Plan tomorrow'}
          disabled={!!busy}
          onPress={() => void run('drafting', () => planTomorrow({ date }))}
        />
      </View>
    )

  const draft = plan.status === 'draft'
  const picked = new Set([...plan.deep, ...plan.important])
  const unlinked = [
    ...new Map(
      plan.candidates
        .filter((c) => picked.has(c.key) && c.key.startsWith('note:') && c.note && !c.note.listId)
        .map((c) => [c.note!.noteId, c.note!.noteTitle]),
    ),
  ]
  const ready = unlinked.every(([noteId]) => chosen[noteId])

  return (
    <View className="gap-4">
      <Heading
        label="Tomorrow"
        date={date}
        status={draft ? `draft, ${plan.candidates.length} tasks considered` : 'accepted'}
      />
      <PlanBlocks
        plan={plan}
        editable={draft}
        onChange={(slots) =>
          void updateSlots({ planId: plan._id, ...slots }).catch((error: unknown) =>
            showToast(errorText(error), 'error'),
          )
        }
      />
      {draft && unlinked.length > 0 && (
        <Docket>
          <DocketHeader label="Lists for these notes" />
          <View className="gap-2 px-5 pb-5">
            <Caption>Each brainstorming note sends its tasks to one list.</Caption>
            {unlinked.map(([noteId, title]) => (
              <Button
                key={noteId}
                variant="outline"
                size="sm"
                label={`${title || 'Untitled'}: ${chosen[noteId] ? 'list chosen' : 'choose a list'}`}
                onPress={() =>
                  router.push({ pathname: '/plan-list', params: { noteId, title } })
                }
              />
            ))}
          </View>
        </Docket>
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
                  lists: unlinked.map(([noteId]) => ({ noteId, listId: chosen[noteId] })),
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
              variant="outline"
              size="sm"
              icon={RotateCcw}
              label="Redraft"
              disabled={!!busy}
              onPress={() => void run('drafting', () => planTomorrow({ date }))}
            />
            <Button
              className="flex-1"
              variant="outline"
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
  const picked = new Set([...plan.deep, ...plan.important])
  const todoIds = plan.candidates
    .filter((c) => c.todoId && picked.has(c.key))
    .map((c) => c.todoId!)
  const done = useLocalQuery('getPlanProgress', {
    todoIds,
    habitIds: plan.rest,
    date: plan.date,
  })
  const finished = Object.values(done).filter(Boolean).length
  return (
    <View className="gap-4">
      <Heading
        label="Today"
        date={plan.date}
        status={`${finished} of ${todoIds.length + plan.rest.length} done`}
      />
      <PlanBlocks plan={plan} editable={false} done={done} />
    </View>
  )
}
