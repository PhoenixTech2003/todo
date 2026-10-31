import { observable } from '@legendapp/state'
import type { TimerTask } from '@todo/backend/convex/pomodoro/timer'

/**
 * The task picked for the next pomodoro, while the timer is idle, and the day
 * whose first 3 hours it counts towards if that was asked for.
 */
export const focusTask$ = observable<
  (TimerTask & { planDate?: string }) | undefined
>(undefined)
