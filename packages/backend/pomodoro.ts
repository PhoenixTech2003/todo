import { useCallback, useEffect, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from './convex/_generated/api'
import {
  finish,
  pause as pauseTimer,
  remainingAt,
  resume as resumeTimer,
  skip as skipTimer,
  start as startTimer,
  idleTimer,
} from './convex/pomodoro/timer'
import type { OptimisticLocalStore } from 'convex/browser'
import type { TimerState, TimerTask } from './convex/pomodoro/timer'

const current = api.pomodoro.queries.current

/** Server time minus this device's, worked out once per launch. */
let clockOffset = 0
let clockSynced = false

export const serverTime = () => Date.now() + clockOffset

/**
 * The one timer, for both apps. Commands show at once and carry when they were
 * made: Convex holds them while offline and sends them on reconnecting.
 */
export function usePomodoro(today: string) {
  const data = useQuery(current, { today })
  const [now, setNow] = useState(serverTime)
  const serverNow = useMutation(api.pomodoro.mutations.serverNow)

  useEffect(() => {
    if (clockSynced) return
    clockSynced = true
    const sent = Date.now()
    serverNow({})
      .then((server) => {
        clockOffset = server - (sent + Date.now()) / 2
      })
      .catch(() => {
        clockSynced = false
      })
  }, [serverNow])

  const running = data?.timer.status === 'running'
  useEffect(() => {
    setNow(serverTime())
    if (!running) return
    const timer = setInterval(() => setNow(serverTime()), 1000)
    return () => clearInterval(timer)
  }, [running, data?.timer.endsAt])

  const optimistic =
    (apply: (state: TimerState, at: number) => TimerState) =>
    (store: OptimisticLocalStore, { at }: { at: number }) => {
      const value = store.getQuery(current, { today })
      if (value)
        store.setQuery(current, { today }, {
          ...value,
          timer: apply(value.timer, at),
        })
    }
  const settings = data?.settings
  const startMutation = useMutation(
    api.pomodoro.mutations.start,
  ).withOptimisticUpdate((store, args) => {
    const value = store.getQuery(current, { today })
    if (value)
      store.setQuery(current, { today }, {
        ...value,
        timer: startTimer(value.timer, value.settings, args.at, args),
      })
  })
  const pauseMutation = useMutation(
    api.pomodoro.mutations.pause,
  ).withOptimisticUpdate(optimistic(pauseTimer))
  const resumeMutation = useMutation(
    api.pomodoro.mutations.resume,
  ).withOptimisticUpdate(optimistic(resumeTimer))
  const skipMutation = useMutation(
    api.pomodoro.mutations.skip,
  ).withOptimisticUpdate((store, { at }) => {
    const value = store.getQuery(current, { today })
    if (value)
      store.setQuery(current, { today }, {
        ...value,
        timer: skipTimer(value.timer, value.settings, at),
      })
  })
  const stopMutation = useMutation(
    api.pomodoro.mutations.stop,
  ).withOptimisticUpdate((store) => {
    const value = store.getQuery(current, { today })
    if (value)
      store.setQuery(current, { today }, {
        ...value,
        timer: idleTimer(value.settings),
      })
  })

  const start = useCallback(
    (link: { task?: TimerTask; planDate?: string } = {}) =>
      startMutation({ at: serverTime(), ...link }),
    [startMutation],
  )
  const pause = useCallback(
    () => pauseMutation({ at: serverTime() }),
    [pauseMutation],
  )
  const resume = useCallback(
    () => resumeMutation({ at: serverTime() }),
    [resumeMutation],
  )
  const skip = useCallback(
    () => skipMutation({ at: serverTime() }),
    [skipMutation],
  )
  const stop = useCallback(
    () => stopMutation({ at: serverTime() }),
    [stopMutation],
  )

  // Offline, the server can't end the phase; the device moves on by itself.
  const timer =
    data && settings
      ? data.timer.status === 'running' &&
        data.timer.endsAt !== undefined &&
        data.timer.endsAt <= now
        ? finish(data.timer, { ...settings, autoStartBreaks: false, autoStartFocus: false }, now)
        : data.timer
      : undefined
  return {
    loading: data === undefined,
    timer,
    settings,
    deep: data?.deep ?? null,
    remainingMs: timer ? remainingAt(timer, now) : 0,
    start,
    pause,
    resume,
    skip,
    stop,
  }
}
