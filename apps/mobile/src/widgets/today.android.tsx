import {
  requestPinWidget,
  requestWidgetUpdate,
} from 'react-native-android-widget'
import { TodayAndroidWidget } from './android/TodayAndroidWidget'
import type { TodayWidgetProps } from './agenda'

export function publishTodayWidget(props: TodayWidgetProps) {
  return requestWidgetUpdate({
    widgetName: 'Today',
    renderWidget: () => <TodayAndroidWidget {...props} />,
  })
}

export async function pinTodayWidget() {
  return requestPinWidget({ widgetName: 'Today' })
}
