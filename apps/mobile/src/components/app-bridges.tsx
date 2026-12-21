import { useMutation } from 'convex/react'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { format } from 'date-fns'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import { api } from '@todo/backend/convex/_generated/api'
import { SoundPlayer } from '@/components/focus/sound-player'
import { useEndFinishedTask, useFocus } from '@/components/focus/use-focus'
import { NotificationPopup } from '@/components/notification-popup'
import {
  COMPLETE_ACTION,
  configureNotifications,
  getPushToken,
  habitIdOf,
  subTaskIdOf,
  showPopup,
  todoIdOf,
  wrapIdOf,
} from '@/notifications'
import { useReplica } from '@/state/provider'
import { ui$ } from '@/state/ui'
import { useTodayWidget } from '@/widgets/use-today-widget'

/** Everything that connects the signed-in replica to the OS. */
export function AppBridges() {
  useTodayWidget()
  useNotifications()
  return (
    <>
      <FocusBridge />
      <NotificationPopup />
    </>
  )
}

/** On its own, since the timer it watches redraws it every second. */
function FocusBridge() {
  const focus = useFocus()
  useEndFinishedTask(focus)
  return <SoundPlayer timer={focus.timer} remainingMs={focus.remainingMs} />
}

function useNotifications() {
  const store = useReplica()
  const register = useMutation(api.notifications.mutation.registerExpoPushToken)
  const ensurePlanSettings = useMutation(api.planner.mutations.ensureSettings)

  // The evening plan draft follows the time zone this phone is in.
  useEffect(() => {
    void ensurePlanSettings({
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }).catch(() => {})
  }, [ensurePlanSettings])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await configureNotifications()
      const token = await getPushToken().catch((error) => {
        console.warn('Could not get a push token', error)
        return null
      })
      if (cancelled || !token) return
      ui$.pushToken.set(token)
      await register({
        token,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
      }).catch((error) => console.warn('Could not register push token', error))
    })()
    return () => {
      cancelled = true
    }
  }, [register])

  useEffect(() => {
    const handle = (response: Notifications.NotificationResponse) => {
      if (response.notification.request.content.data?.pomodoro) {
        router.push('/focus')
        return
      }
      if (typeof response.notification.request.content.data?.stoic === 'string') {
        router.push('/stoic')
        return
      }
      const wrapId = wrapIdOf(response.notification)
      if (wrapId) {
        router.push({ pathname: '/wrapped/[id]', params: { id: wrapId } })
        return
      }
      // The evening draft of tomorrow's plan carries only the planned date.
      if (
        typeof response.notification.request.content.data?.date === 'string'
      ) {
        router.push('/plan')
        return
      }
      const habitId = habitIdOf(response.notification)
      if (habitId) {
        // A habit to break's check-in has no action; a slip needs its reason.
        if (
          response.actionIdentifier === COMPLETE_ACTION &&
          response.notification.request.content.data?.breaking !== 'true'
        )
          void store
            .act('toggleHabitCompletion', {
              habitId,
              date: format(new Date(), 'yyyy-MM-dd'),
              completed: true,
            })
            .catch(() => {})
        else router.navigate('/habits')
        return
      }
      const todoId = todoIdOf(response.notification)
      if (!todoId) return
      const subTaskId = subTaskIdOf(response.notification)
      if (subTaskId && response.actionIdentifier === COMPLETE_ACTION) {
        void store
          .act('toggleSubTask', { subTaskId, completed: true })
          .catch(() => {})
        return
      }
      // A subtask reminder opens its parent, where the subtask is listed.
      if (response.actionIdentifier === COMPLETE_ACTION) {
        void store
          .act('toggleTodoStatus', { todoId, status: 'completed' })
          .catch(() => {})
        return
      }
      router.push({ pathname: '/todo/[id]', params: { id: todoId } })
    }
    // A tap that cold-started the app arrives before this listener exists.
    const last = Notifications.getLastNotificationResponse()
    if (last) {
      handle(last)
      Notifications.clearLastNotificationResponse()
    }
    const received = Notifications.addNotificationReceivedListener(showPopup)
    const responded =
      Notifications.addNotificationResponseReceivedListener(handle)
    return () => {
      received.remove()
      responded.remove()
    }
  }, [store])
}
