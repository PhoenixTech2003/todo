import TodayWidget from './TodayWidget'
import type { TodayWidgetProps } from './agenda'

export function publishTodayWidget(props: TodayWidgetProps) {
  TodayWidget.updateSnapshot(props)
}

/** iOS adds widgets from the home screen editor. */
export async function pinTodayWidget() {
  return false
}
