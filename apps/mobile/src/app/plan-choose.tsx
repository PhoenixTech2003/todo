import { Text } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useEffect, useRef, useState } from 'react'
import { useAction, useMutation } from 'convex/react'
import { useObservable, useValue } from '@legendapp/state/react'
import { NotebookPen, Plus } from 'lucide-react-native'
import { api } from '@todo/backend/convex/_generated/api'
import {
  fromNotes,
  options,
  reason,
  replaceAt,
  unlinkedNotes,
} from '@todo/backend/convex/planner/edit'
import type { Slot } from '@todo/backend/convex/planner/rank'
import { errorText, usePlan } from '@/components/plan/use-plan'
import { Caption, SearchBar, SheetBody, SheetTitle } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { planCreated$, planLists$ } from '@/state/plan'
import { showToast } from '@/state/ui'

/** The best pick for a slot of a plan, then every other task or habit it can take. */
export default function PlanChoose() {
  const params = useLocalSearchParams<{
    date: string
    slot: Slot
    index: string
  }>()
  const { overview, today } = usePlan()
  const updateSlots = useMutation(api.planner.mutations.updateSlots)
  const updateAccepted = useAction(api.planner.actions.updateAccepted)
  const theme = useTheme()
  const search$ = useObservable('')
  const search = useValue(search$).trim().toLowerCase()
  const [busy, setBusy] = useState(false)
  const rest = params.slot === 'rest'
  /** Stops waiting for a note's list to be chosen in the list picker. */
  const waiting = useRef<() => void>(undefined)
  useEffect(() => () => waiting.current?.(), [])
  const plan = params.date === today ? overview?.today : overview?.tomorrow
  const refreshNotes = useAction(api.planner.actions.refreshNotes)
  // Brings in what was brainstormed since the draft.
  const planId =
    plan && plan.status !== 'denied' && !rest ? plan._id : undefined
  useEffect(() => {
    if (planId) void refreshNotes({ planId }).catch(() => {})
  }, [planId, refreshNotes])
  /** A todo the create sheet made for this slot, picked once it syncs. */
  const made = useValue(planCreated$)
  const picked = useRef(false)
  useEffect(() => {
    planCreated$.set(undefined)
    return () => planCreated$.set(undefined)
  }, [])
  useEffect(() => {
    if (!made || picked.current) return
    if (!plan?.candidates.some((c) => c.key === `todo:${made}`)) return
    picked.current = true
    pick(`todo:${made}`)
    // `pick` reads the plan afresh each render; the plan is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made, plan])

  // Notes' tasks picked for an accepted plan move into To-do as they join it.
  function pick(key: string) {
    if (!plan || plan.status === 'denied' || busy) return
    const slots = replaceAt(plan, params.slot, Number(params.index), key)
    const lists = planLists$.peek()
    const unlinked = unlinkedNotes(plan, [key])
    const missing = unlinked.find((note) => !lists[note.noteId])
    if (plan.status === 'accepted' && fromNotes(key) && missing) {
      // Carry on with the pick once the picker has a list for the note.
      waiting.current?.()
      waiting.current = planLists$[missing.noteId].onChange(({ value }) => {
        if (!value) return
        waiting.current?.()
        pick(key)
      })
      router.push({ pathname: '/plan-list', params: missing })
      return
    }
    setBusy(true)
    void (
      plan.status === 'accepted' && fromNotes(key)
        ? updateAccepted({
            planId: plan._id,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            ...slots,
            lists: unlinked.map((note) => ({
              noteId: note.noteId,
              listId: lists[note.noteId],
            })),
          })
        : updateSlots({ planId: plan._id, ...slots })
    )
      .then(() => router.back())
      .catch((error: unknown) => showToast(errorText(error), 'error'))
      .finally(() => setBusy(false))
  }

  if (!plan || plan.status === 'denied') return <SheetBody>{null}</SheetBody>
  const byKey = new Map(plan.candidates.map((c) => [c.key, c]))
  const habits = new Map(plan.habits.map((h) => [h.id, h]))

  const matches = (key: string) =>
    (byKey.get(key)?.title ?? habits.get(key)?.title ?? '')
      .toLowerCase()
      .includes(search)
  const [best, ...ranked] = options(plan, params.slot)
  const others = ranked.filter(matches)

  const item = (key: string) => {
    const candidate = byKey.get(key)
    const habit = habits.get(key)
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        disabled={busy}
        onPress={() => pick(key)}
        className="min-h-16 gap-1 rounded-2xl border border-hairline bg-card px-5 py-4 active:bg-muted"
      >
        <Text className="text-[15px] font-sans-semibold text-foreground">
          {candidate?.title ?? habit?.title}
        </Text>
        <View className="flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
          <Caption numberOfLines={2} className="max-w-full shrink">
            {candidate
              ? reason(candidate, plan.date)
              : habit?.focus
                ? 'Focus habit'
                : 'Habit'}
          </Caption>
          {candidate?.parent && (
            <Caption numberOfLines={1} className="max-w-full shrink">
              ↳ {candidate.parent.title}
            </Caption>
          )}
          {candidate?.location && (
            <Caption numberOfLines={1} className="max-w-full shrink">
              {candidate.location}
            </Caption>
          )}
          {candidate?.note && (
            <NotebookPen size={11} color={theme.mutedForeground} />
          )}
        </View>
      </Pressable>
    )
  }

  return (
    // The search stays in view while the list scrolls under it.
    <SheetBody stickyHeaderIndices={[1]}>
      <SheetTitle
        eyebrow={params.date === today ? 'Today' : 'Tomorrow'}
        title={rest ? 'Choose a habit' : 'Choose a task'}
        subtitle="The best pick first, then everything else in ranked order."
      />
      <View className="-mx-6 flex-row items-center gap-2 bg-card px-6 py-2">
        <View className="flex-1">
          <SearchBar
            value$={search$}
            placeholder={rest ? 'Find a habit' : 'Find a task'}
          />
        </View>
        {!rest && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create a task for this slot"
            disabled={busy || !!made}
            onPress={() =>
              router.push({
                pathname: '/todo/edit',
                params: { date: plan.date, plan: '1' },
              })
            }
            className="size-13 items-center justify-center rounded-2xl bg-primary active:opacity-70"
          >
            <Plus size={20} color={theme.primaryForeground} />
          </Pressable>
        )}
      </View>
      {made && <Caption>Created. It joins this slot once it syncs.</Caption>}
      {best && matches(best) && (
        <View className="gap-2">
          <Caption className="uppercase tracking-widest">Best pick</Caption>
          {item(best)}
        </View>
      )}
      {others.length > 0 && (
        <View className="gap-2">
          <Caption className="uppercase tracking-widest">All available</Caption>
          {others.map(item)}
        </View>
      )}
      {!(best && matches(best)) && !others.length && (
        <Caption>Nothing matches.</Caption>
      )}
    </SheetBody>
  )
}
