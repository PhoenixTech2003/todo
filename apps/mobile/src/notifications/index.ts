import * as Device from 'expo-device'
import Constants from 'expo-constants'
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { focusScreenOpen$ } from '@/state/focus'
import { ui$ } from '@/state/ui'

/** Must match convex/notifications/push.ts. */
export const CHANNEL_ID = 'alerts'
export const SOUND = 'todo_alert.wav'
/** Earlier channels whose sound can no longer be changed; removed on start. */
const RETIRED_CHANNELS = ['reminders']
export const CATEGORY_ID = 'todo'
export const HABIT_CATEGORY_ID = 'habit'
export const SUBTASK_CATEGORY_ID = 'subtask'
export const COMPLETE_ACTION = 'complete'

/**
 * In the foreground the app shows its own pop-up instead of the system banner,
 * but the chime still plays. A pomodoro ending stays quiet with the timer on
 * screen, where it can be seen.
 */
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const quiet = isQuietPomodoro(notification)
    return {
      shouldPlaySound: !quiet,
      shouldSetBadge: false,
      shouldShowBanner: false,
      shouldShowList: !quiet,
    }
  },
})

function isQuietPomodoro(notification: Notifications.Notification) {
  return (
    !!notification.request.content.data?.pomodoro && focusScreenOpen$.peek()
  )
}

export async function configureNotifications() {
  if (Platform.OS === 'android') {
    // Android binds the sound to the channel, and a channel's sound can never
    // change once created. Rename the channel to ship a new sound.
    for (const id of RETIRED_CHANNELS)
      await Notifications.deleteNotificationChannelAsync(id)
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      sound: SOUND,
      vibrationPattern: [0, 250, 120, 250, 120, 250],
      lightColor: '#E8553A',
    })
  }
  for (const category of [CATEGORY_ID, SUBTASK_CATEGORY_ID, HABIT_CATEGORY_ID])
    await Notifications.setNotificationCategoryAsync(category, [
      {
        identifier: COMPLETE_ACTION,
        buttonTitle: 'Mark done',
        options: { opensAppToForeground: true },
      },
    ])
}

/** Asks for permission and returns this device's Expo push token. */
export async function getPushToken(): Promise<string | null> {
  if (!Device.isDevice) return null
  const current = await Notifications.getPermissionsAsync()
  const { status } = current.granted
    ? current
    : await Notifications.requestPermissionsAsync()
  if (status !== 'granted') return null
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId
  if (!projectId) {
    console.warn('Push notifications need an EAS project ID (eas init)')
    return null
  }
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId })
  return data
}

export function todoIdOf(notification: Notifications.Notification) {
  const id = notification.request.content.data?.todoId
  return typeof id === 'string' ? id : undefined
}

export function subTaskIdOf(notification: Notifications.Notification) {
  const id = notification.request.content.data?.subTaskId
  return typeof id === 'string' ? id : undefined
}

export function habitIdOf(notification: Notifications.Notification) {
  const id = notification.request.content.data?.habitId
  return typeof id === 'string' ? id : undefined
}

export function wrapIdOf(notification: Notifications.Notification) {
  const id = notification.request.content.data?.wrapId
  return typeof id === 'string' ? id : undefined
}

/** Shows a foreground notification as the in-app pop-up. */
export function showPopup(notification: Notifications.Notification) {
  if (isQuietPomodoro(notification)) return
  const { title, body } = notification.request.content
  ui$.popup.set({
    id: notification.request.identifier,
    title: title ?? 'Todo',
    body: body ?? '',
    todoId: todoIdOf(notification),
    habitId: habitIdOf(notification),
    breaking: notification.request.content.data?.breaking === 'true',
    subTaskId: subTaskIdOf(notification),
    wrapId: wrapIdOf(notification),
  })
}

/** A local preview of the pop-up and chime, used from the settings sheet. */
export async function sendTestNotification() {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Reminders are on',
      body: 'This is how a due todo will sound.',
      sound: SOUND,
      categoryIdentifier: CATEGORY_ID,
    },
    trigger:
      Platform.OS === 'android'
        ? {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 1,
            channelId: CHANNEL_ID,
          }
        : null,
  })
}
