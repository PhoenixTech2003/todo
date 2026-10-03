import { registerWidgetTaskHandler } from 'react-native-android-widget'
import { agendaProps, signedOutProps } from './agenda'
import { TodayAndroidWidget } from './android/TodayAndroidWidget'
import { convex } from '@/lib/convex'
import { getReplica } from '@/state/replica'
import { getLocalUserId } from '@/state/session'

/** Refresh the overview from local data when the launcher adds or updates it. */
registerWidgetTaskHandler(async ({ widgetAction, renderWidget }) => {
  if (widgetAction === 'WIDGET_DELETED') return
  const userId = await getLocalUserId()
  if (!userId) {
    renderWidget(<TodayAndroidWidget {...signedOutProps} />)
    return
  }
  const store = getReplica(convex, userId)
  await store.hydrated
  renderWidget(<TodayAndroidWidget {...agendaProps(store.records$.peek())} />)
})
