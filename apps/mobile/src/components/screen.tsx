import type { ReactNode } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { router } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from '@/components/typography'
import { SettingsButton, ThemeToggle } from '@/components/header-buttons'
import { useTheme } from '@/lib/theme'

export const BOTTOM_SPACING = 40

export function Screen({
  title,
  subtitle,
  back,
  actions,
  children,
  toolbar,
  scroll = true,
}: {
  title: ReactNode
  subtitle?: ReactNode
  back?: boolean
  actions?: ReactNode
  children: ReactNode
  toolbar?: ReactNode
  scroll?: boolean
}) {
  const insets = useSafeAreaInsets()
  const theme = useTheme()
  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="gap-2 border-b border-hairline px-4 py-2">
        <View className="min-h-11 flex-row items-center gap-2">
          {back && (
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={8}
              className="size-11 items-center justify-center rounded-2xl border border-control-border bg-card active:opacity-70"
            >
              <ChevronLeft size={20} color={theme.foreground} />
            </Pressable>
          )}
          <View className="min-w-0 flex-1">
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              className="font-sans-semibold text-xl text-foreground"
            >
              {title}
            </Text>
            {subtitle ? (
              <Text className="text-xs text-muted-foreground">{subtitle}</Text>
            ) : null}
          </View>
          <ThemeToggle />
          <SettingsButton />
          {actions}
        </View>
        {toolbar}
      </View>
      {scroll ? (
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{
            paddingTop: 16,
            paddingBottom: insets.bottom + BOTTOM_SPACING,
            paddingHorizontal: 20,
            gap: 24,
          }}
        >
          {children}
        </ScrollView>
      ) : (
        <View className="flex-1 px-5 pt-4">{children}</View>
      )}
    </View>
  )
}
