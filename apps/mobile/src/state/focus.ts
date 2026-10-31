import { observable } from '@legendapp/state'
import type { TimerTask } from '@todo/backend/convex/pomodoro/timer'

/** The task picked for the next pomodoro, while the timer is idle. */
export const focusTask$ = observable<TimerTask | undefined>(undefined)
