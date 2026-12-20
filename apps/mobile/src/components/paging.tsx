import type { PageControls } from '@todo/backend/paging'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useEffect } from 'react'
import { Pressable, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { Text } from '@/components/typography'
import { useTheme } from '@/lib/theme'
import { useSyncStatus } from '@/state/provider'

export { usePages } from '@todo/backend/paging'

export function Pager({ page }: { page: PageControls }) {
  const theme = useTheme()
  const { current, pages, total, start, end, go } = page
  if (pages <= 1) return null
  return (
    <View className="flex-row flex-wrap items-center justify-center gap-2 rounded-2xl bg-card px-3 py-2">
      <Text
        accessibilityLiveRegion="polite"
        className="mr-auto text-[13px] text-muted-foreground"
      >
        {start + 1}–{end} of {total}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous page"
        disabled={current === 1}
        onPress={() => go(current - 1)}
        className="size-11 items-center justify-center rounded-xl bg-muted active:opacity-70"
        style={{ opacity: current === 1 ? 0.35 : 1 }}
      >
        <ChevronLeft size={20} color={theme.primary} />
      </Pressable>
      <Text className="font-sans-semibold text-[14px] text-foreground">
        {current} / {pages}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next page"
        disabled={current === pages}
        onPress={() => go(current + 1)}
        className="size-11 items-center justify-center rounded-xl bg-muted active:opacity-70"
        style={{ opacity: current === pages ? 0.35 : 1 }}
      >
        <ChevronRight size={20} color={theme.primary} />
      </Pressable>
    </View>
  )
}

/**
 * True while a signed-in device is fetching its data for the first time —
 * the only time a local-first screen has nothing to show yet.
 */
export function useFirstSync() {
  return useSyncStatus() === 'loading'
}

/** A block that pulses while content is on its way. */
export function Skeleton({
  width,
  height = 12,
  radius = 6,
}: {
  width: number | `${number}%`
  height?: number
  radius?: number
}) {
  const theme = useTheme()
  const pulse = useSharedValue(0.45)
  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1, { duration: 750, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    )
  }, [pulse])
  const style = useAnimatedStyle(() => ({ opacity: pulse.value }))
  return (
    <Animated.View
      style={[
        { width, height, borderRadius: radius, backgroundColor: theme.muted },
        style,
      ]}
    />
  )
}

const WIDTHS: Array<`${number}%`> = ['72%', '54%', '64%', '46%', '58%']

/** Placeholder entries shaped like todo rows: box, title, chip, gutter. */
export function RowsSkeleton({
  rows = 3,
  checkbox = true,
}: {
  rows?: number
  checkbox?: boolean
}) {
  return (
    <View accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: rows }, (_, i) => (
        <View
          key={i}
          className="flex-row items-start gap-3 border-t border-hairline px-5 py-4"
        >
          {checkbox && <Skeleton width={22} height={22} radius={11} />}
          <View className="flex-1 gap-2.5">
            <Skeleton width={WIDTHS[i % WIDTHS.length]} height={14} />
            <Skeleton width={84} height={10} />
          </View>
          <Skeleton width={36} height={10} />
        </View>
      ))}
    </View>
  )
}

/** Placeholder cards shaped like workspace and list entries. */
export function CardsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View
      className="gap-3"
      accessibilityLabel="Loading"
      accessibilityRole="progressbar"
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          className="flex-row items-center gap-3 rounded-2xl border border-hairline bg-card px-5 py-5"
        >
          <View className="flex-1 gap-2.5">
            <Skeleton width={WIDTHS[i % WIDTHS.length]} height={16} />
            <Skeleton width={96} height={10} />
          </View>
          <Skeleton width={18} height={18} radius={9} />
        </View>
      ))}
    </View>
  )
}
