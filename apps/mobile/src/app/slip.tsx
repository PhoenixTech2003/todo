import { Text } from '@/components/typography'
import { format } from 'date-fns'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { Plus } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import {
  MAX_REASON_LENGTH,
  cleanReason,
} from '@todo/backend/convex/habits/slips'
import { Button, Caption, Field, SheetBody, SheetTitle } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'

/**
 * Logs a slip on a habit to break. As the reason is typed, the reasons already
 * logged are searched below it; tapping one logs the slip with that reason, so
 * the same trigger is always spelled the same way and can be counted.
 */
export default function SlipSheet() {
  const theme = useTheme()
  const { habitId, date } = useLocalSearchParams<{
    habitId: string
    date: string
  }>()
  const today = format(new Date(), 'yyyy-MM-dd')
  const habit = useLocalQuery('getHabitsWithStatus', { today }).find(
    (h) => h._id === habitId,
  )
  const reason$ = useObservable('')
  const query = useValue(reason$)
  const reasons = useLocalQuery('getSlipReasons', { habitId, query })
  const toggle = useLocalMutation('toggleHabitCompletion')
  const typed = cleanReason(query)
  const known = reasons.find(
    (r) => r.reason.toLocaleLowerCase() === typed?.toLocaleLowerCase(),
  )
  if (!habit) return null
  const day = format(new Date(`${date}T12:00:00`), 'EEE d MMM')

  const log = (reason: string | null) =>
    toggle({ habitId, date, completed: true, reason })
      .then(() => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        router.back()
        showToast(
          date === today
            ? 'Slip logged. Tomorrow starts a new run.'
            : `Slip logged for ${day}.`,
        )
      })
      .catch((error: Error) => showToast(error.message, 'error'))

  return (
    <SheetBody>
      <SheetTitle
        eyebrow={date === today ? 'Slipped today' : `Slipped on ${day}`}
        title={habit.title}
        subtitle="Name what led to it. Knowing the trigger is half of beating it."
      />
      <Field
        value$={reason$}
        label="What led to it?"
        placeholder="Bored after dinner"
        maxLength={MAX_REASON_LENGTH}
        returnKeyType="done"
        onSubmitEditing={() => void log(known?.reason ?? typed)}
        autoFocus
      />
      {reasons.length > 0 && (
        <View className="gap-2">
          <Caption className="uppercase tracking-widest">
            {query.trim() ? 'Logged before' : 'Your reasons'}
          </Caption>
          <View className="overflow-hidden rounded-2xl border border-hairline">
            {reasons.slice(0, 8).map((r, i) => (
              <Pressable
                key={r.reason}
                onPress={() => void log(r.reason)}
                accessibilityRole="button"
                accessibilityLabel={`Log with reason ${r.reason}`}
                className="min-h-12 flex-row items-center gap-3 px-4 py-3 active:bg-muted"
                style={
                  i
                    ? { borderTopWidth: 1, borderColor: theme.hairline }
                    : undefined
                }
              >
                <Text
                  numberOfLines={1}
                  className="flex-1 text-[15px] text-foreground"
                >
                  {r.reason}
                </Text>
                <Caption>×{r.count}</Caption>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <View className="gap-3">
        {typed && !known ? (
          <Button
            label={`Log “${typed}”`}
            icon={Plus}
            onPress={() => void log(typed)}
          />
        ) : null}
        <Button
          label="Log without a reason"
          variant="outline"
          onPress={() => void log(null)}
        />
      </View>
    </SheetBody>
  )
}
