import { Text } from '@/components/typography'

import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useValue } from '@legendapp/state/react'
import { PILL_CLEARANCE } from '@/components/ui'
import { UpdateBanner } from '@/components/update-banner'
import { cn } from '@/lib/cn'
import { ui$ } from '@/state/ui'

/** Floating layers above every screen: the update card and toasts. */
export function Overlays() {
  return (
    <>
      <UpdateBanner />
      <Toast />
    </>
  )
}

/** Transient confirmations, floating just above the tab pill. */
function Toast() {
  const toast = useValue(ui$.toast)
  const insets = useSafeAreaInsets()
  if (!toast) return null
  return (
    <Animated.View
      key={toast.id}
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(160)}
      pointerEvents="none"
      className="absolute left-0 right-0 items-center"
      style={{ bottom: insets.bottom + PILL_CLEARANCE - 32 }}
    >
      <Text
        className={cn(
          'overflow-hidden rounded-full px-4 py-2.5 text-[13px] font-sans-semibold',
          toast.tone === 'error'
            ? 'bg-destructive text-destructive-foreground'
            : 'bg-foreground text-background',
        )}
      >
        {toast.message}
      </Text>
    </Animated.View>
  )
}
