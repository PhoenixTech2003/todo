import { useColorScheme } from 'react-native'
import { useValue } from '@legendapp/state/react'
import { preferences$ } from '@/state/preferences'

import { palette } from './palette'

export type Palette = (typeof palette)['light'] | (typeof palette)['dark']

export function useAppColorScheme() {
  const system = useColorScheme()
  const mode = useValue(preferences$.theme)
  return mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode
}

export function useTheme(): Palette {
  return palette[useAppColorScheme()]
}

/** Navigation and fixed controls share the card surface and a clearer outline. */
export function useContrastSurface() {
  const theme = useTheme()
  return {
    background: theme.card,
    border: theme.controlBorder,
    foreground: theme.foreground,
    mutedForeground: theme.mutedForeground,
  }
}

/** Shared priority hues for badges, checkboxes, and labels. */
export function priorityColor(
  theme: Palette,
  priority: 'high' | 'medium' | 'low' | 'none' | undefined,
) {
  if (priority === 'high') return theme.destructive
  if (priority === 'medium') return theme.medium
  if (priority === 'low') return theme.low
  return theme.border
}
