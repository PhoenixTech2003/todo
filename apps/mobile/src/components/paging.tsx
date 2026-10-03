import { useObservable, useValue } from '@legendapp/state/react'
import { ChevronDown } from 'lucide-react-native'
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

export const PAGE_SIZE = 20

/**
 * Renders a long list a page at a time. The page grows with "Show more" and
 * starts over when `resetKey` changes (a new search, filter or screen).
 */
export function usePaged<T>(
  items: Array<T>,
  resetKey: unknown = undefined,
  pageSize = PAGE_SIZE,
) {
  const count$ = useObservable(pageSize)
  const count = useValue(count$)
  const key = JSON.stringify(resetKey ?? null)
  useEffect(() => {
    count$.set(pageSize)
  }, [key, pageSize, count$])
  return {
    visible: items.length > count ? items.slice(0, count) : items,
    remaining: Math.max(0, items.length - count),
    more: () => count$.set((current) => current + pageSize),
  }
}

/** The last row of a paged list. */
export function LoadMore({
  remaining,
  onPress,
  standalone,
}: {
  remaining: number
  onPress: () => void
  /** Below a stack of cards rather than inside a ruled sheet. */
  standalone?: boolean
}) {
  const theme = useTheme()
  if (remaining <= 0) return null
  const next = Math.min(remaining, PAGE_SIZE)
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Show ${next} more, ${remaining} left`}
      className={
        standalone
          ? 'min-h-12 flex-row items-center justify-center gap-1.5 rounded-2xl border border-hairline bg-card active:bg-muted/60'
          : 'min-h-12 flex-row items-center justify-center gap-1.5 border-t border-hairline active:bg-muted/60'
      }
    >
      <Text className="font-sans-semibold text-[13px] text-primary">
        Show {next} more
      </Text>
      <Text className="text-[13px] text-muted-foreground">
        · {remaining} left
      </Text>
      <ChevronDown size={15} color={theme.primary} />
    </Pressable>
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
