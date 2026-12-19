import { useValue } from '@legendapp/state/react'
import type { IslandSettings } from '@todo/island'
import { observable, observe, syncState, when } from '@legendapp/state'
import { Appearance, Platform } from 'react-native'
import { persisted } from './storage'
import { palette } from '@/lib/palette'

export type ThemeMode = 'system' | 'light' | 'dark'

/** Device-level preferences, kept across sign-outs. */
export const preferences$ = observable(
  persisted<{
    theme: ThemeMode
    island?: IslandSettings
    /** Create sheets stay open after adding, for writing several in a row. */
    keepAdding?: boolean
  }>({
    initial: { theme: 'system', keepAdding: false },
    persist: { name: 'todo-preferences-v1' },
  }),
)

/**
 * Native controls follow Appearance; web overrides the same CSS tokens.
 * System mode releases the override so OS changes continue to apply.
 */
export function startThemePreference() {
  preferences$.get()
  void when(syncState(preferences$).isPersistLoaded, () =>
    observe(() => {
      const mode = preferences$.theme.get()
      if (Platform.OS === 'web') {
        if (typeof document === 'undefined') return
        for (const [key, value] of Object.entries(palette.light)) {
          if (typeof value !== 'string') continue
          const token = `--color-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`
          if (mode === 'system')
            document.documentElement.style.removeProperty(token)
          else
            document.documentElement.style.setProperty(
              token,
              palette[mode][key as keyof typeof palette.light] as string,
            )
        }
        document.documentElement.style.colorScheme =
          mode === 'system' ? 'light dark' : mode
      } else {
        Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode)
      }
    }),
  )
}

// The native DOM view has no durable browser storage. Keep these alongside theme.
export function useIslandPreferences() {
  const settings = useValue(preferences$.island)
  return {
    settings: settings ?? { character: 'Fox' as const, muted: false },
    save: async (value: IslandSettings) => {
      preferences$.island.set(value)
    },
  }
}
