import * as Updates from 'expo-updates'
import { Sparkles } from 'lucide-react-native'
import { useEffect } from 'react'
import { AppState, View } from 'react-native'
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useValue } from '@legendapp/state/react'
import { Text } from '@/components/typography'
import { Button, BOTTOM_SPACING } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { ui$ } from '@/state/ui'
import { fetchLatestUpdate, updatesActive } from '@/updates'

/**
 * Updates download quietly at launch and when the app comes back to the
 * foreground. Once one is ready, this card offers to restart into it now;
 * otherwise it applies on the next launch anyway.
 */
export function UpdateBanner() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const { isUpdatePending, downloadedUpdate } = Updates.useUpdates()
  const deferred = useValue(ui$.updateDeferred)

  useEffect(() => {
    if (!updatesActive) return
    const check = () => {
      fetchLatestUpdate().catch((error) =>
        console.warn('Update check failed', error),
      )
    }
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') check()
    })
    return () => foreground.remove()
  }, [])

  const id = downloadedUpdate?.updateId ?? 'pending'
  if (!isUpdatePending || deferred === id) return null
  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(160)}
      className="absolute left-4 right-4"
      style={{ bottom: insets.bottom + BOTTOM_SPACING }}
    >
      <View
        className="flex-row items-center gap-3 rounded-3xl border border-hairline bg-card p-3 pl-4"
        style={{
          shadowColor: '#2B211A',
          shadowOpacity: 0.16,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
        }}
      >
        <Sparkles size={18} color={theme.primary} />
        <View className="flex-1">
          <Text className="font-sans-semibold text-[14px] text-foreground">
            A new version is ready
          </Text>
          <Text className="text-[12px] text-muted-foreground">
            Restart to use it now, or it applies next launch.
          </Text>
        </View>
        <Button
          label="Later"
          variant="ghost"
          size="sm"
          onPress={() => ui$.updateDeferred.set(id)}
        />
        <Button
          label="Restart"
          size="sm"
          onPress={() => void Updates.reloadAsync()}
        />
      </View>
    </Animated.View>
  )
}
