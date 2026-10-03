import { observable } from '@legendapp/state'

export type Popup = {
  id: string
  title: string
  body: string
  /** Present when the message is about a todo the user can act on. */
  todoId?: string
  habitId?: string
  /** A subtask reminder also carries its parent `todoId`. */
  subTaskId?: string
}

export type Toast = { id: string; message: string; tone: 'default' | 'error' }

/**
 * App-wide UI state. Screen-local state lives in `useObservable` inside each
 * screen; this holds only what several parts of the app read or write.
 */
export const ui$ = observable({
  /** The in-app pop-up shown when a notification arrives in the foreground. */
  popup: null as Popup | null,
  toast: null as Toast | null,
  /** Set while the device's push token is being registered. */
  pushToken: null as string | null,
  /** The downloaded update the user chose to apply later, by update ID. */
  updateDeferred: null as string | null,
})

let toastTimer: ReturnType<typeof setTimeout> | undefined

export function showToast(message: string, tone: Toast['tone'] = 'default') {
  clearTimeout(toastTimer)
  ui$.toast.set({ id: String(Date.now()), message, tone })
  toastTimer = setTimeout(() => ui$.toast.set(null), 2600)
}
