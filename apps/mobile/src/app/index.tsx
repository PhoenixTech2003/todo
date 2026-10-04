import { Text } from '@/components/typography'
import { format } from 'date-fns'
import * as Haptics from 'expo-haptics'
import { Redirect, router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { ArrowUpRight, Check, CloudOff, RefreshCw } from 'lucide-react-native'
import { Pressable, ScrollView, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Logo } from '@/components/logo'
import { palette } from '@/lib/palette'
import { useLocalUserId } from '@/state/session'

export default function Index() {
  const signedIn = !!useLocalUserId()
  if (signedIn) return <Redirect href="/today" />
  return <Welcome />
}

function Welcome() {
  const insets = useSafeAreaInsets()
  const colors = palette.dark
  const start = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    router.push('/sign-in')
  }

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingHorizontal: 28,
        paddingTop: insets.top + 28,
        paddingBottom: insets.bottom + 24,
      }}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar style="light" />
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <Logo size={28} bottom={colors.primary} />
          <Text
            className="text-[20px] font-sans-semibold tracking-tight"
            style={{ color: colors.foreground }}
          >
            Todo
          </Text>
        </View>
        <Text
          className="font-sans-medium text-[9px] uppercase tracking-[2px]"
          style={{ color: colors.mutedForeground }}
        >
          A little more space.
        </Text>
      </View>

      <Animated.View
        entering={FadeInDown.duration(450)}
        className="flex-1 justify-center gap-8 py-10"
      >
        <View className="gap-4">
          <Text
            className="font-sans-medium text-[10px] uppercase tracking-[3px]"
            style={{ color: colors.primary }}
          >
            LESS NOISE. MORE LIFE.
          </Text>
          <Text
            className="text-[52px] font-sans-medium leading-[55px] tracking-[-2.5px]"
            style={{ color: colors.foreground }}
          >
            Your day,{'\n'}with room{'\n'}to{' '}
            <Text style={{ color: colors.primary }}>breathe.</Text>
          </Text>
          <Text
            className="max-w-[310px] text-[15px] leading-6"
            style={{ color: colors.mutedForeground }}
          >
            A considered home for your tasks, plans, and the small habits that
            move you forward.
          </Text>
        </View>

        <View
          className="overflow-hidden rounded-[26px] border p-5"
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            transform: [{ rotate: '-2deg' }],
          }}
        >
          <View className="mb-5 flex-row items-center justify-between">
            <Text
              className="text-[22px] font-sans-semibold tracking-tight"
              style={{ color: colors.foreground }}
            >
              A day in balance.
            </Text>
            <Text
              className="font-sans-medium text-[9px]"
              style={{ color: colors.mutedForeground }}
            >
              {format(new Date(), 'dd / MM')}
            </Text>
          </View>
          {[
            { title: 'Make something meaningful', time: '09:30', done: true },
            { title: 'A moment to reset', time: '12:00', done: false },
            { title: 'Leave time for yourself', time: '18:00', done: false },
          ].map((task) => (
            <View
              key={task.title}
              className="flex-row items-center gap-3 border-t py-4"
              style={{ borderColor: colors.border }}
            >
              <View
                className="size-6 items-center justify-center rounded-full border"
                style={{
                  borderColor: task.done
                    ? colors.primary
                    : colors.mutedForeground,
                  backgroundColor: task.done ? colors.primary : 'transparent',
                }}
              >
                {task.done && (
                  <Check
                    size={14}
                    color={colors.primaryForeground}
                    strokeWidth={3}
                  />
                )}
              </View>
              <Text
                className="flex-1 text-[13px]"
                style={{
                  color: task.done ? colors.mutedForeground : colors.foreground,
                  textDecorationLine: task.done ? 'line-through' : 'none',
                }}
              >
                {task.title}
              </Text>
              <Text
                className="font-sans-medium text-[10px]"
                style={{ color: colors.mutedForeground }}
              >
                {task.time}
              </Text>
            </View>
          ))}
          <View
            className="mt-2 h-1 overflow-hidden rounded-full"
            style={{ backgroundColor: colors.border }}
          >
            <View
              className="h-full w-1/3 rounded-full"
              style={{ backgroundColor: colors.primary }}
            />
          </View>
        </View>
      </Animated.View>

      <View className="gap-5">
        <View className="flex-row items-center justify-center gap-5">
          <View className="flex-row items-center gap-2">
            <CloudOff size={14} color={colors.mutedForeground} />
            <Text
              className="text-[11px]"
              style={{ color: colors.mutedForeground }}
            >
              Offline ready
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            <RefreshCw size={14} color={colors.mutedForeground} />
            <Text
              className="text-[11px]"
              style={{ color: colors.mutedForeground }}
            >
              Always in sync
            </Text>
          </View>
        </View>
        <Pressable
          onPress={start}
          accessibilityRole="button"
          className="min-h-16 flex-row items-center justify-between rounded-[20px] px-6 py-4 active:opacity-80"
          style={{ backgroundColor: colors.primary }}
        >
          <Text
            className="text-[16px] font-sans-semibold"
            style={{ color: colors.primaryForeground }}
          >
            Find your focus
          </Text>
          <ArrowUpRight size={23} color={colors.primaryForeground} />
        </Pressable>
        <Pressable
          onPress={start}
          accessibilityRole="button"
          className="min-h-11 items-center justify-center"
        >
          <Text
            className="text-[12px]"
            style={{ color: colors.mutedForeground }}
          >
            Already here?{' '}
            <Text style={{ color: colors.foreground }}>Sign in</Text>
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  )
}
