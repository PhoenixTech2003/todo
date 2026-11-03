import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from './convex/_generated/api'
import {
  finish,
  pause as pauseTimer,
  remainingAt,
  resume as resumeTimer,
  skip as skipTimer,
  start as startTimer,
  syncedOffset,
  taskDone,
  idleTimer,
} from './convex/pomodoro/timer'
import type { OptimisticLocalStore } from 'convex/browser'
import type { PomodoroSettings, TimerState, TimerTask } from './convex/pomodoro/timer'

const current = api.pomodoro.queries.current

/** Device clocks get corrected and machines sleep, so this is kept up to date. */
const SYNC_EVERY_MS = 5 * 60 * 1000
const SYNC_CHECK_MS = 30_000
/** A new connection's first replies are slow, so a launch takes a few at once. */
const SYNCS_ON_LAUNCH = 3

/** Server time minus this device's, once a trustworthy answer has come back. */
let clockOffset: number | null = null
let estimate: { offset: number; roundTrip: number } | null = null
let syncs = 0
let syncedAt = 0
let syncing = false
let saveOffset: ((offset: number) => void) | undefined

/** Tells this run of the app from the others, for its own queued commands. */
const device = Math.random().toString(36).slice(2)

/**
 * Lets the offset outlive a launch, so a command made offline before this
 * launch's first sync still knows the time. The first sync replaces it.
 */
export function keepClockOffset(
  saved: number | undefined,
  save: (offset: number) => void,
) {
  if (saved !== undefined && Number.isFinite(saved)) clockOffset = saved
  saveOffset = save
}

export const serverTime = () => Date.now() + (clockOffset ?? 0)

/** Left out until synced: the server then goes by its own clock. */
const stamp = () => (clockOffset === null ? undefined : serverTime())

function syncClock(ask: () => Promise<number>) {
  const sent = Date.now()
  if (
    syncing ||
    (syncs >= SYNCS_ON_LAUNCH && Math.abs(sent - syncedAt) < SYNC_EVERY_MS)
  )
    return
  syncing = true
  ask()
    .then((server) => {
      const received = Date.now()
      const next = syncedOffset(estimate, sent, received, server)
      if (!next) return
      estimate = next
      syncs++
      syncedAt = received
      if (next.offset !== clockOffset) saveOffset?.(next.offset)
      clockOffset = next.offset
    })
    .catch(() => {})
    .finally(() => {
      syncing = false
    })
}

/** Offline, the server can't end the phase; the device moves on by itself. */
const settled = (state: TimerState, settings: PomodoroSettings, at: number) =>
  state.status === 'running' && state.endsAt !== undefined && state.endsAt <= at
    ? finish(state, { ...settings, autoStartBreaks: false, autoStartFocus: false }, at)
    : state

/**
 * The one timer, for both apps. Commands show at once and carry when they were
 * made: Convex holds them while offline and sends them on reconnecting.
 */
export function usePomodoro(today: string) {
  const data = useQuery(current, { today })
  const [now, setNow] = useState(serverTime)
  const serverNow = useMutation(api.pomodoro.mutations.serverNow)

  useEffect(() => {
    const sync = () => syncClock(() => serverNow({}))
    sync()
    const check = setInterval(sync, SYNC_CHECK_MS)
    return () => clearInterval(check)
  }, [serverNow])

  const running = data?.timer.status === 'running'
  const endsAt = data?.timer.endsAt
  useEffect(() => {
    setNow(serverTime())
    if (!running) return
    // On the second of the countdown itself, so every device turns over together.
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const time = serverTime()
      setNow(time)
      const toNext = ((endsAt ?? time) - time) % 1000
      timer = setTimeout(tick, toNext > 0 ? toNext : 1000 + toNext)
    }
    tick()
    return () => clearTimeout(timer)
  }, [running, endsAt])

  // What every command says about itself: when, and on which state it acted.
  const rev = useRef<number>(undefined)
  rev.current = data?.rev
  const seen = () => ({ at: stamp(), base: rev.current, device })

  const optimistic =
    (
      apply: (
        state: TimerState,
        at: number,
        settings: PomodoroSettings,
      ) => TimerState,
    ) =>
    (store: OptimisticLocalStore, { at }: { at?: number }) => {
      const value = store.getQuery(current, { today })
      const when = at ?? serverTime()
      if (value)
        store.setQuery(current, { today }, {
          ...value,
          timer: apply(
            settled(value.timer, value.settings, when),
            when,
            value.settings,
          ),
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
        timer: startTimer(value.timer, value.settings, args.at ?? serverTime(), args),
      })
  })
  const pauseMutation = useMutation(
    api.pomodoro.mutations.pause,
  ).withOptimisticUpdate(optimistic(pauseTimer))
  const resumeMutation = useMutation(
    api.pomodoro.mutations.resume,
  ).withOptimisticUpdate(
    optimistic((state, at, settings) => resumeTimer(state, settings, at)),
  )
  const skipMutation = useMutation(
    api.pomodoro.mutations.skip,
  ).withOptimisticUpdate((store, { at }) => {
    const value = store.getQuery(current, { today })
    const when = at ?? serverTime()
    if (value)
      store.setQuery(current, { today }, {
        ...value,
        timer: skipTimer(
          settled(value.timer, value.settings, when),
          value.settings,
          when,
        ),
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

  const endTaskMutation = useMutation(
    api.pomodoro.mutations.endTask,
  ).withOptimisticUpdate((store, { taskId }) => {
    const value = store.getQuery(current, { today })
    if (value?.timer.task?.id === taskId)
      store.setQuery(current, { today }, {
        ...value,
        timer: taskDone(value.timer, value.settings, serverTime()),
      })
  })

  const start = useCallback(
    (link: { task?: TimerTask; planDate?: string } = {}) =>
      startMutation({ ...seen(), ...link }),
    [startMutation],
  )
  const pause = useCallback(
    () => pauseMutation(seen()),
    [pauseMutation],
  )
  const resume = useCallback(
    () => resumeMutation(seen()),
    [resumeMutation],
  )
  const skip = useCallback(
    () => skipMutation(seen()),
    [skipMutation],
  )
  const stop = useCallback(
    () => stopMutation(seen()),
    [stopMutation],
  )

  const endTask = useCallback(
    (taskId: string) => endTaskMutation({ ...seen(), taskId }),
    [endTaskMutation],
  )

  const timer = data && settings ? settled(data.timer, settings, now) : undefined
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
    endTask,
  }
}
