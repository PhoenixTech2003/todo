import { Text } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useMutation } from 'convex/react'
import { NotebookPen } from 'lucide-react-native'
import { api } from '@todo/backend/convex/_generated/api'
import { options, reason, replaceAt } from '@todo/backend/convex/planner/edit'
import type { Slot } from '@todo/backend/convex/planner/rank'
import { errorText, usePlan } from '@/components/plan/use-plan'
import { Caption, SheetBody, SheetTitle } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { showToast } from '@/state/ui'

/** Every task or habit a slot of a plan can take, best first. */
export default function PlanChoose() {
  const params = useLocalSearchParams<{ date: string; slot: Slot; index: string }>()
  const { overview, today } = usePlan()
  const updateSlots = useMutation(api.planner.mutations.updateSlots)
  const theme = useTheme()
  const plan = params.date === today ? overview?.today : overview?.tomorrow
  const rest = params.slot === 'rest'
  if (!plan || plan.status === 'denied') return <SheetBody>{null}</SheetBody>
  const byKey = new Map(plan.candidates.map((c) => [c.key, c]))
  const habits = new Map(plan.habits.map((h) => [h.id, h]))

  const pick = (key: string) =>
    updateSlots({
      planId: plan._id,
      ...replaceAt(plan, params.slot, Number(params.index), key),
    })
      .then(() => router.back())
      .catch((error: unknown) => showToast(errorText(error), 'error'))

  return (
    <SheetBody>
      <SheetTitle
        eyebrow={params.date === today ? 'Today' : 'Tomorrow'}
        title={rest ? 'Choose a habit' : 'Choose a task'}
        subtitle="In the order the plan ranks them."
      />
      <View className="gap-2">
        {options(plan, params.slot).map((key) => {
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
        })}
      </View>
    </SheetBody>
  )
}
