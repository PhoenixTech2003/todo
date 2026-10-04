import { Text } from '@/components/typography'
import * as Haptics from 'expo-haptics'
import { CalendarDays, Flame, Layers2, Inbox, Sun } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Tabs } from 'expo-router'
import type { LucideIcon } from 'lucide-react-native'
import type { ComponentProps } from 'react'
import { useContrastSurface, useTheme } from '@/lib/theme'

type TabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>['tabBar']>
>[0]

const ICONS: Record<string, LucideIcon> = {
  today: Sun,
  inbox: Inbox,
  calendar: CalendarDays,
  habits: Flame,
  workspaces: Layers2,
}

/** A bordered dock separates navigation from content in both color schemes. */
export function PillTabBar({ state, descriptors, navigation }: TabBarProps) {
  const insets = useSafeAreaInsets()
  const theme = useTheme()
  const contrastSurface = useContrastSurface()
  const [keyboardVisible, setKeyboardVisible] = useState(() =>
    Keyboard.isVisible(),
  )

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true),
    )
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false),
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])

  if (keyboardVisible) return null

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          bottom: Math.max(insets.bottom, 12),
          left: Math.max(insets.left, 12),
          right: Math.max(insets.right, 12),
        },
      ]}
    >
      <View
        style={[
          styles.dock,
          {
            backgroundColor: contrastSurface.background,
            borderColor: contrastSurface.border,
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index
          const { options } = descriptors[route.key]
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : (options.title ?? route.name)
          const Icon = ICONS[route.name] ?? Sun
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={
                options.tabBarAccessibilityLabel ?? options.title ?? label
              }
              testID={options.tabBarButtonTestID}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                })
                if (!focused && !event.defaultPrevented) {
                  void Haptics.selectionAsync()
                  navigation.navigate(route.name, route.params)
                }
              }}
              onLongPress={() =>
                navigation.emit({ type: 'tabLongPress', target: route.key })
              }
              style={({ pressed }) => [
                styles.tab,
                {
                  backgroundColor: focused ? theme.primary : 'transparent',
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <View style={styles.icon}>
                <Icon
                  size={22}
                  strokeWidth={focused ? 2.3 : 1.8}
                  color={
                    focused
                      ? theme.primaryForeground
                      : contrastSurface.mutedForeground
                  }
                />
              </View>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                style={[
                  styles.label,
                  {
                    color: focused
                      ? theme.primaryForeground
                      : contrastSurface.mutedForeground,
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', alignItems: 'center' },
  dock: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    columnGap: 4,
    paddingVertical: 8,
    borderRadius: 22,
    borderWidth: 1,
    shadowColor: '#17120F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 16,
    elevation: 12,
  },
  tab: {
    flex: 1,
    minHeight: 64,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  icon: {
    width: 48,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 11, lineHeight: 16, fontFamily: 'InterSemiBold' },
})
