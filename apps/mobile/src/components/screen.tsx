import { useState } from 'react'
import type { ReactNode } from 'react'
import { Image, Pressable, StyleSheet, View } from 'react-native'
import { router } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Text } from '@/components/typography'
import { Logo } from '@/components/logo'
import { SettingsButton, ThemeToggle } from '@/components/header-buttons'
import { useTheme } from '@/lib/theme'

/** Room under scrolling content for the floating navigation dock. */
export const PILL_CLEARANCE = 128

export function Screen({
  title,
  subtitle,
  back,
  actions,
  children,
  toolbar,
  scene,
  scroll = true,
}: {
  title: ReactNode
  subtitle?: ReactNode
  back?: boolean
  actions?: ReactNode
  children: ReactNode
  toolbar?: ReactNode
  scene?: 'air' | 'village' | 'meadow'
  scroll?: boolean
}) {
  const insets = useSafeAreaInsets()
  const theme = useTheme()
  const reduceMotion = useReducedMotion()
  const offset = useSharedValue(0)
  const [titleHeight, setTitleHeight] = useState(subtitle ? 74 : 46)
  const [rowHeight, setRowHeight] = useState(44)
  const [toolbarHeight, setToolbarHeight] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(0)
  const collapseDistance = titleHeight + 28
  const top = insets.top + 16
  const expandedHeaderHeight =
    top + rowHeight + collapseDistance + toolbarHeight + 16
  const progress = useDerivedValue(() =>
    Math.min(1, Math.max(0, offset.value) / collapseDistance),
  )
  const onScroll = useAnimatedScrollHandler((event) => {
    offset.value = Math.max(0, event.contentOffset.y)
  })
  const spaceStyle = useAnimatedStyle(() => ({
    height: collapseDistance * (1 - progress.value),
  }))
  const logoStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - progress.value * 4),
  }))
  const largeTitleStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? Number(progress.value < 0.5)
      : Math.max(0, 1 - Math.max(0, progress.value - 0.5) / 0.35),
    transform: reduceMotion
      ? []
      : [
          { translateX: back ? 52 * progress.value : 0 },
          { translateY: -(rowHeight + 16) * progress.value },
          { scale: 1 - 0.5 * progress.value },
        ],
  }))
  const compactTitleStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? Number(progress.value >= 0.5)
      : Math.min(1, Math.max(0, (progress.value - 0.6) / 0.35)),
  }))
  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - progress.value * 3),
  }))

  const header = (
    <View
      pointerEvents="box-none"
      style={[
        styles.header,
        {
          paddingTop: top,
          backgroundColor: theme.background,
          borderBottomColor: theme.hairline,
        },
      ]}
    >
      <View
        onLayout={(event) => setRowHeight(event.nativeEvent.layout.height)}
        style={styles.topRow}
      >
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
        <View style={styles.titleSlot} pointerEvents="none">
          {!back && (
            <Animated.View
              style={[styles.brand, logoStyle]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <Logo size={34} />
              <Text className="font-sans-bold text-[18px] tracking-tight text-foreground">
                Todo
              </Text>
            </Animated.View>
          )}
          <Animated.View
            style={compactTitleStyle}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            aria-hidden
          >
            <Text
              numberOfLines={1}
              className="font-sans-semibold text-[20px] leading-7 tracking-[-0.4px] text-foreground"
            >
              {title}
            </Text>
          </Animated.View>
        </View>
        <View style={styles.actions}>
          <ThemeToggle />
          <SettingsButton />
          {actions}
        </View>
      </View>
      <Animated.View style={spaceStyle} pointerEvents="none">
        <View
          style={styles.expandedTitle}
          onLayout={(event) => setTitleHeight(event.nativeEvent.layout.height)}
        >
          {scene && (
            <Animated.View style={[styles.scene, subtitleStyle]}>
              <Image
                accessible={false}
                source={require('../../../../assets/landscapes.jpg')}
                resizeMode="stretch"
                style={{
                  width: 222,
                  height: 222,
                  right: 0,
                  position: 'absolute',
                  top: scene === 'air' ? 0 : scene === 'village' ? -74 : -148,
                }}
              />
            </Animated.View>
          )}
          <Animated.View
            style={[
              styles.titleTransform,
              largeTitleStyle,
              scene && { paddingRight: 100 },
            ]}
          >
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              className="text-[33px] font-sans-bold leading-[40px] tracking-[-1.3px] text-foreground"
            >
              {title}
            </Text>
          </Animated.View>
          {subtitle ? (
            <Animated.View
              style={[
                styles.subtitle,
                subtitleStyle,
                scene && { paddingRight: 100 },
              ]}
            >
              <Text className="text-[14px] leading-5 text-muted-foreground">
                {subtitle}
              </Text>
            </Animated.View>
          ) : null}
        </View>
      </Animated.View>
      {toolbar ? (
        <View
          style={styles.toolbar}
          onLayout={(event) =>
            setToolbarHeight(event.nativeEvent.layout.height)
          }
        >
          {toolbar}
        </View>
      ) : null}
    </View>
  )

  return (
    <View
      className="flex-1 bg-background"
      onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
    >
      {scroll ? (
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          scrollIndicatorInsets={{ top: top + rowHeight + toolbarHeight + 16 }}
          contentContainerStyle={{
            paddingTop: expandedHeaderHeight + 20,
            paddingBottom: insets.bottom + PILL_CLEARANCE,
            paddingHorizontal: 20,
            gap: 24,
            // Short pages can still collapse without resizing the scroll viewport.
            minHeight: viewportHeight + collapseDistance,
          }}
          style={styles.scroller}
        >
          {children}
        </Animated.ScrollView>
      ) : (
        <View
          style={{
            flex: 1,
            paddingTop: expandedHeaderHeight + 20,
            paddingHorizontal: 20,
          }}
        >
          {children}
        </View>
      )}
      {header}
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    zIndex: 1,
  },
  topRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 1,
  },
  titleSlot: { flex: 1, minWidth: 0, justifyContent: 'center' },
  brand: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  expandedTitle: { position: 'absolute', top: 24, left: 0, right: 0 },
  titleTransform: { transformOrigin: 'left top' },
  subtitle: { marginTop: 8 },
  scene: {
    position: 'absolute',
    right: 0,
    top: 2,
    width: 90,
    height: 72,
    overflow: 'hidden',
    borderRadius: 19,
  },
  toolbar: { paddingTop: 20 },
  scroller: { flex: 1 },
})
