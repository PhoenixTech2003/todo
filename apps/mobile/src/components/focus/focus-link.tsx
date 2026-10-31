import { Text } from '@/components/typography'
import { router } from 'expo-router'
import { ArrowUpRight, Timer } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { PHASE_LABEL, clock } from '@todo/backend/convex/pomodoro/timer'
import { phaseInk, useFocus } from './use-focus'
import { useTheme } from '@/lib/theme'

/** The way to the timer from Today, with the time left once it's on. */
export function FocusLink() {
  const theme = useTheme()
  const { timer, deep, remainingMs } = useFocus()
  const on = !!timer && timer.status !== 'idle'
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/focus')}
      className="min-h-16 flex-row items-center gap-3 rounded-[24px] border border-hairline bg-card px-5 py-4 active:bg-muted"
    >
      <Timer
        size={18}
        color={on ? phaseInk(theme, timer.phase) : theme.mutedForeground}
      />
      <View className="min-w-0 flex-1">
        <Text
          className="text-[15px] font-sans-semibold text-foreground"
          style={{ fontVariant: ['tabular-nums'] }}
        >
          {on
            ? `${clock(remainingMs)} · ${PHASE_LABEL[timer.phase]}`
            : 'Start a pomodoro'}
        </Text>
        <Text numberOfLines={1} className="text-[12px] text-muted-foreground">
          {on && timer.task
            ? timer.task.title
            : deep?.left
              ? `${deep.left} ${deep.left === 1 ? 'pomo' : 'pomos'} left for your first 3 hours`
              : 'Focus time, tracked by task'}
        </Text>
      </View>
      <ArrowUpRight size={16} color={theme.mutedForeground} />
    </Pressable>
  )
}
