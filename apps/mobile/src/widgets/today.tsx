import type { TodayWidgetProps } from './agenda'

/** Platforms without a home-screen widget. */
export function publishTodayWidget(_props: TodayWidgetProps) {}

export async function pinTodayWidget() {
  return false
}
