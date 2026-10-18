import { Text } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useMutation } from 'convex/react'
import { useObservable, useValue } from '@legendapp/state/react'
import { NotebookPen } from 'lucide-react-native'
import { api } from '@todo/backend/convex/_generated/api'
import { options, reason, replaceAt } from '@todo/backend/convex/planner/edit'
import type { Slot } from '@todo/backend/convex/planner/rank'
import { errorText, usePlan } from '@/components/plan/use-plan'
import { Caption, SearchBar, SheetBody, SheetTitle } from '@/components/ui'
import { useTheme } from '@/lib/theme'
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
  const theme = useTheme()
  const search$ = useObservable('')
  const search = useValue(search$).trim().toLowerCase()
  const plan = params.date === today ? overview?.today : overview?.tomorrow
  const rest = params.slot === 'rest'
  if (!plan || plan.status === 'denied') return <SheetBody>{null}</SheetBody>
  const byKey = new Map(plan.candidates.map((c) => [c.key, c]))
  const habits = new Map(plan.habits.map((h) => [h.id, h]))

  const matches = (key: string) =>
    (byKey.get(key)?.title ?? habits.get(key)?.title ?? '')
      .toLowerCase()
      .includes(search)
  const [best, ...ranked] = options(plan, params.slot)
  const others = ranked.filter(matches)

  const pick = (key: string) =>
    updateSlots({
      planId: plan._id,
      ...replaceAt(plan, params.slot, Number(params.index), key),
    })
      .then(() => router.back())
      .catch((error: unknown) => showToast(errorText(error), 'error'))

  const item = (key: string) => {
    const candidate = byKey.get(key)
    const habit = habits.get(key)
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        onPress={() => void pick(key)}
        className="min-h-16 gap-1 rounded-2xl border border-hairline bg-card px-5 py-4 active:bg-muted"
      >
        <Text className="text-[15px] font-sans-semibold text-foreground">
          {candidate?.title ?? habit?.title}
        </Text>
        <View className="flex-row items-center gap-2">
          <Caption>
            {candidate
              ? reason(candidate, plan.date)
              : habit?.focus
                ? 'Focus habit'
                : 'Habit'}
          </Caption>
          {candidate?.location && <Caption>{candidate.location}</Caption>}
          {candidate?.note && (
            <NotebookPen size={11} color={theme.mutedForeground} />
          )}
        </View>
      </Pressable>
    )
  }

  return (
    <SheetBody>
      <SheetTitle
        eyebrow={params.date === today ? 'Today' : 'Tomorrow'}
        title={rest ? 'Choose a habit' : 'Choose a task'}
        subtitle="The best pick first, then everything else in ranked order."
      />
      <SearchBar
        value$={search$}
        placeholder={rest ? 'Find a habit' : 'Find a task'}
      />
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
