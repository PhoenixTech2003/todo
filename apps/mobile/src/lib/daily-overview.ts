import { palette } from './palette'

/** Shared content and colors for the Today card and home-screen widgets. */
export const overviewColors = {
  background: palette.dark.background,
  border: palette.dark.controlBorder,
  foreground: palette.dark.foreground,
  muted: palette.dark.mutedForeground,
  primary: palette.dark.primary,
  track: palette.dark.border,
} as const

export function dailyOverview(todos: ReadonlyArray<{ status: string }>) {
  const total = todos.length
  const completed = todos.filter((todo) => todo.status === 'completed').length
  const remaining = total - completed
  return {
    total,
    completed,
    remaining,
    percentage: total ? Math.round((completed / total) * 100) : 0,
    headline: remaining
      ? 'A little focus.\nA lot of progress.'
      : total
        ? 'A day well done.'
        : 'A fresh start.',
  }
}
