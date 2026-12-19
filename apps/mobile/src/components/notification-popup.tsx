import { Text } from '@/components/typography'
import { format } from 'date-fns'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { BellRing, X } from 'lucide-react-native'
import { useEffect } from 'react'
import { Pressable, View } from 'react-native'
import Animated, { SlideInUp, SlideOutUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useValue } from '@legendapp/state/react'
import { Button } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useReplica } from '@/state/provider'
import { showToast, ui$ } from '@/state/ui'

/**
 * A reminder that lands while the app is open drops in from the top as a
 * card you can act on, instead of the system banner.
 */
export function NotificationPopup() {
  const popup = useValue(ui$.popup)
  const store = useReplica()
  const theme = useTheme()
  const insets = useSafeAreaInsets()

  useEffect(() => {
    if (!popup) return
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
    const timer = setTimeout(() => ui$.popup.set(null), 7000)
    return () => clearTimeout(timer)
  }, [popup])

  if (!popup) return null
  const dismiss = () => ui$.popup.set(null)
  const { todoId, habitId, subTaskId, wrapId, breaking, stoic } = popup
  const markDone = () => {
    dismiss()
    const done = habitId
      ? store.act('toggleHabitCompletion', {
          habitId,
          date: format(new Date(), 'yyyy-MM-dd'),
          completed: true,
        })
      : subTaskId
        ? store.act('toggleSubTask', { subTaskId, completed: true })
        : store.act('toggleTodoStatus', {
            todoId: todoId!,
            status: 'completed',
          })
    done
      .then(() => showToast(habitId ? 'Marked for today' : 'Struck off'))
      .catch((error: Error) => showToast(error.message, 'error'))
  }
  return (
    <Animated.View
      key={popup.id}
      entering={SlideInUp.springify().damping(18)}
      exiting={SlideOutUp.duration(200)}
      className="absolute left-3 right-3 z-50"
      style={{ top: insets.top + 8 }}
    >
      <View
        className="gap-3 rounded-3xl border border-hairline bg-card p-4"
        style={{
          shadowColor: '#2B211A',
          shadowOpacity: 0.2,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 12 },
          elevation: 16,
        }}
      >
        <View className="flex-row items-start gap-3">
          <View className="size-10 items-center justify-center rounded-full bg-primary/15">
            <BellRing size={19} color={theme.primary} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-[15px] font-sans-bold text-foreground">
              {popup.title}
            </Text>
            {popup.body ? (
              <Text className="text-sm leading-5 text-muted-foreground">
                {popup.body}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={dismiss}
            hitSlop={10}
            accessibilityLabel="Dismiss"
          >
            <X size={18} color={theme.mutedForeground} />
          </Pressable>
        </View>
        {stoic && (
          <Button
            label="Open the challenge"
            size="sm"
            onPress={() => {
              dismiss()
              router.push('/stoic')
            }}
          />
        )}
        {wrapId && (
          <Button
            label="Open your wrap"
            size="sm"
            onPress={() => {
              dismiss()
              router.push({ pathname: '/wrapped/[id]', params: { id: wrapId } })
            }}
          />
        )}
        {(todoId || habitId) && (
          <View className="flex-row gap-2">
            <Button
              label="View"
              variant="outline"
              size="sm"
              className="flex-1"
              onPress={() => {
                dismiss()
                if (todoId)
                  router.push({
                    pathname: '/todo/[id]',
                    params: { id: todoId },
                  })
                else router.navigate('/habits')
              }}
            />
            {breaking && habitId ? (
              <Button
                label="Log a slip"
                size="sm"
                className="flex-1"
                onPress={() => {
                  dismiss()
                  router.push({
                    pathname: '/slip',
                    params: {
                      habitId,
                      date: format(new Date(), 'yyyy-MM-dd'),
                    },
                  })
                }}
              />
            ) : (
              <Button
                label="Mark done"
                size="sm"
                className="flex-1"
                onPress={markDone}
              />
            )}
          </View>
        )}
      </View>
    </Animated.View>
  )
}
