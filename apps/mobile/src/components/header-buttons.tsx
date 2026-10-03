import { router } from 'expo-router'
import { Moon, Settings, Sun } from 'lucide-react-native'
import { Pressable } from 'react-native'
import * as Haptics from 'expo-haptics'
import { Text } from '@/components/typography'
import type { SyncStatus } from '@/state/provider'
import { useSyncStatus } from '@/state/provider'
import { preferences$ } from '@/state/preferences'
import { useAppColorScheme, useContrastSurface, useTheme } from '@/lib/theme'

const BUTTON =
  'min-h-11 min-w-11 flex-row items-center justify-center gap-1.5 rounded-2xl border px-3 active:opacity-70'
/** Flips between light and dark; System is chosen in Settings. */
export function ThemeToggle() {
  const contrastSurface = useContrastSurface()
  const dark = useAppColorScheme() === 'dark'
  const Icon = dark ? Sun : Moon
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync()
        preferences$.theme.set(dark ? 'light' : 'dark')
      }}
      accessibilityRole="button"
      accessibilityLabel={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      hitSlop={6}
      className={BUTTON}
      style={{
        backgroundColor: contrastSurface.background,
        borderColor: contrastSurface.border,
      }}
    >
      <Icon size={18} color={contrastSurface.foreground} />
    </Pressable>
  )
}

/** Sync only needs attention when changes aren't reaching the cloud. */
const ATTENTION: Partial<Record<SyncStatus, string>> = {
  offline: 'Offline',
  'signed-out': 'Sign in',
}

export function SettingsButton() {
  const contrastSurface = useContrastSurface()
  const theme = useTheme()
  const attention = ATTENTION[useSyncStatus()]
  return (
    <Pressable
      onPress={() => router.push('/account')}
      accessibilityRole="button"
      accessibilityLabel={attention ? `Settings. ${attention}` : 'Settings'}
      hitSlop={6}
      className={BUTTON}
      style={{
        backgroundColor: contrastSurface.background,
        borderColor: contrastSurface.border,
      }}
    >
      <Settings
        size={18}
        color={attention ? theme.medium : contrastSurface.foreground}
      />
      {attention && (
        <Text
          className="font-sans-semibold text-[10px] uppercase tracking-wider"
          style={{ color: theme.medium }}
        >
          {attention}
        </Text>
      )}
    </Pressable>
  )
}
