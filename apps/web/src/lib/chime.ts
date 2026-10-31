import { toast } from 'sonner'
import { desktop } from './desktop'

let chime: HTMLAudioElement | undefined

/** Plays the alert sound; a browser may refuse before the first interaction. */
export function playChime() {
  chime ??= new Audio('/sounds/alert.wav')
  chime.currentTime = 0
  void chime.play().catch(() => {})
}

/** A system notification on the desktop, a toast in the browser. */
export function announce(
  alert: { title: string; body: string; path: string },
  sound: boolean,
) {
  if (sound) playChime()
  if (desktop) desktop.notify(alert)
  else toast(alert.title, { description: alert.body })
}
