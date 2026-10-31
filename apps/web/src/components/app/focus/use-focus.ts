import { format } from 'date-fns'
import { useValue } from '@legendapp/state/react'
import { keepClockOffset, usePomodoro } from '@todo/backend/pomodoro'
import { useReplica } from '@/state/provider'

const CLOCK_OFFSET = 'focus-clock-offset'
if (typeof localStorage !== 'undefined')
  keepClockOffset(
    Number(localStorage.getItem(CLOCK_OFFSET) ?? undefined),
    (offset) => localStorage.setItem(CLOCK_OFFSET, String(offset)),
  )

/** The shared timer for this device's calendar day. */
export function useFocus() {
  const store = useReplica()
  // The replica's clock ticks every 30s, so the day rolls over at midnight.
  const today = format(new Date(useValue(store.clock$)), 'yyyy-MM-dd')
  return { today, ...usePomodoro(today) }
}

/** Each phase's ink, the same everywhere the timer is drawn. */
export const PHASE_INK = {
  focus: 'var(--primary)',
  shortBreak: 'var(--chart-3)',
  longBreak: 'var(--chart-2)',
} as const
