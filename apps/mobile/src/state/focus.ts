import { observable } from '@legendapp/state'
import type { TimerTask } from '@todo/backend/convex/pomodoro/timer'

/** The task picked for the next pomodoro, while the timer is idle. */
/** Whether the timer screen is showing: it needs no alert to say time's up. */
export const focusScreenOpen$ = observable(false)

export const focusTask$ = observable<TimerTask | undefined>(undefined)
