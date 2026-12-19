import { observable } from '@legendapp/state'

export type Popup = {
  id: string
  title: string
  body: string
  /** Present when the message is about a todo the user can act on. */
  todoId?: string
  habitId?: string
  /** A habit to break: the pop-up offers to log a slip, never "Mark done". */
  breaking?: boolean
  /** A subtask reminder also carries its parent `todoId`. */
  subTaskId?: string
  /** A finished week's or month's wrap, opened as its story. */
  wrapId?: string
  /** The day's Stoic challenge or its evening review. */
  stoic?: boolean
}

export type Toast = { id: string; message: string; tone: 'default' | 'error' }

export type DialogButton = {
  text: string
  style?: 'default' | 'cancel' | 'destructive'
  onPress?: () => void
}
/** A question asked in the app's own card, in place of the system alert. */
export type Dialog = {
  id: string
  title: string
  message?: string
  buttons: Array<DialogButton>
}

/**
 * App-wide UI state. Screen-local state lives in `useObservable` inside each
 * screen; this holds only what several parts of the app read or write.
 */
export const ui$ = observable({
  /** The in-app pop-up shown when a notification arrives in the foreground. */
  popup: null as Popup | null,
  toast: null as Toast | null,
  dialog: null as Dialog | null,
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

/**
 * Asks in the app's own dialog, shaped like `Alert.alert` so it reads the
 * same at the call site. A button closes the dialog, then runs its action.
 */
export function showDialog(
  title: string,
  message: string | undefined,
  buttons: Array<DialogButton> = [{ text: 'OK' }],
) {
  ui$.dialog.set({ id: String(Date.now()), title, message, buttons })
}
