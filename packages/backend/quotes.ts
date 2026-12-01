import { useQuery } from 'convex/react'
import { api } from './convex/_generated/api'
import { breakSeed, pickQuote } from './convex/quotes/pick'
import type { PomodoroSettings, TimerState } from './convex/pomodoro/timer'

/** This break's quote, the same on every device; none while focusing. */
export function useBreakQuote(timer?: TimerState, settings?: PomodoroSettings) {
  const on = !!settings && settings.quotes !== false
  const quotes = useQuery(api.quotes.queries.list, on ? {} : 'skip')
  const seed = timer && breakSeed(timer)
  if (!on || !quotes || seed === undefined) return undefined
  return pickQuote(quotes, seed, !!settings.favouriteQuotesOnly)
}
