import { useState } from 'react'
import { Redirect, router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import * as Haptics from 'expo-haptics'
import { ArrowRight, Check } from 'lucide-react-native'
import { Pressable, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { taskXP } from '@todo/island/progress'
import { Logo } from '@/components/logo'
import { TaskLevel } from '@/components/task-level'
import { Text } from '@/components/typography'
import { palette } from '@/lib/palette'
import { useLocalUserId } from '@/state/session'

const examples = ['Take a morning walk', 'Write a page', 'Read for 20 minutes']
const colors = palette.dark

export default function Index() {
  if (useLocalUserId()) return <Redirect href="/today" />
  return <Welcome />
}

function Welcome() {
  const insets = useSafeAreaInsets()
  const [done, setDone] = useState([true, false, false])
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingHorizontal: 26,
        paddingTop: insets.top + 24,
        paddingBottom: insets.bottom + 24,
      }}
      showsVerticalScrollIndicator={false}
    >
      <StatusBar style="light" />
      <View className="flex-row items-center gap-3">
        <Logo size={42} />
        <Text
          className="font-sans-bold text-[24px] tracking-tight"
          style={{ color: colors.foreground }}
        >
          Todo
        </Text>
      </View>
      <View className="flex-1 justify-center gap-7 py-8">
        <View className="gap-3">
          <Text
            className="text-[44px] font-sans-bold leading-[49px] tracking-[-1.6px]"
            style={{ color: colors.foreground }}
          >
            Ember Isle{'\n'}
            <Text className="font-sans-bold" style={{ color: colors.primary }}>
              in your pocket
            </Text>
          </Text>
          <Text
            className="text-[16px] leading-6"
            style={{ color: colors.mutedForeground }}
          >
            Plan your day, track habits, and carry your progress between
            devices.
          </Text>
        </View>
        <View
          className="gap-3 rounded-[26px] border p-5"
          style={{ backgroundColor: colors.card, borderColor: colors.border }}
        >
          <Text
            className="font-sans-semibold text-[13px]"
            style={{ color: colors.success }}
          >
            Try a task for {taskXP} XP
          </Text>
          <View>
            {examples.map((title, i) => (
              <Pressable
                key={title}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: done[i] }}
                onPress={() => {
                  void Haptics.selectionAsync()
                  setDone((current) =>
                    current.map((value, index) =>
                      index === i ? !value : value,
                    ),
                  )
                }}
                className="min-h-12 flex-row items-center gap-3 border-b py-2 active:opacity-70"
                style={{ borderColor: colors.border }}
              >
                <View
                  className="size-6 items-center justify-center rounded-lg border"
                  style={{
                    borderColor: done[i]
                      ? colors.primary
                      : colors.mutedForeground,
                    backgroundColor: done[i] ? colors.primary : 'transparent',
                  }}
                >
                  {done[i] && (
                    <Check
                      size={15}
                      color={colors.primaryForeground}
                      strokeWidth={3}
                    />
                  )}
                </View>
                <Text
                  className="flex-1 text-[15px]"
                  style={{
                    color: done[i] ? colors.mutedForeground : colors.foreground,
                    textDecorationLine: done[i] ? 'line-through' : 'none',
                  }}
                >
                  {title}
                </Text>
              </Pressable>
            ))}
          </View>
          <TaskLevel completed={done.filter(Boolean).length} />
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/sign-in')}
        className="min-h-16 flex-row items-center justify-between rounded-[20px] px-6 py-4 active:opacity-80"
        style={{ backgroundColor: colors.primary }}
      >
        <Text
          className="text-[16px] font-sans-bold"
          style={{ color: colors.primaryForeground }}
        >
          Sign in or create an account
        </Text>
        <ArrowRight size={22} color={colors.primaryForeground} />
      </Pressable>
    </ScrollView>
  )
}
