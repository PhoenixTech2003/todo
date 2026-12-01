/**
 * ── The timer ──
 *
 * One timer per person, whichever device starts it. Nothing here ticks: a
 * running phase is stored as when it ends, and each device works out the time
 * left. Pure on purpose, so the server's mutations and the apps' optimistic
 * updates move through exactly the same states.
 */

export type Phase = 'focus' | 'shortBreak' | 'longBreak'
export type Status = 'idle' | 'running' | 'paused' | 'waiting'
export type TimerTask = { id: string; title: string }

export type PomodoroSettings = {
  focusMinutes: number
  shortBreakMinutes: number
  longBreakMinutes: number
  /** A long break follows every this many focus blocks. */
  longBreakEvery: number
  autoStartBreaks: boolean
  autoStartFocus: boolean
  /** Whether the web and desktop apps chime. The phone follows its channel. */
  sound: boolean
  /** Whether breaks show a quote; absent means they do. */
  quotes?: boolean
  /** Breaks show favourite quotes only. */
  favouriteQuotesOnly?: boolean
}

export const DEFAULT_SETTINGS: PomodoroSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  sound: true,
}

export const LIMITS = {
  focusMinutes: { min: 1, max: 180 },
  shortBreakMinutes: { min: 1, max: 60 },
  longBreakMinutes: { min: 1, max: 120 },
  longBreakEvery: { min: 2, max: 12 },
} as const

export type TimerState = {
  phase: Phase
  status: Status
  /** The phase's full length, for the dial. */
  durationMs: number
  /** While running. */
  endsAt?: number
  /** While paused. */
  remainingMs?: number
  /** When the focus block first started. */
  startedAt?: number
  /** Focus blocks finished since the last long break. */
  cycleCount: number
  /** When the last focus block ended, to tell a break from a proper rest. */
  focusEndedAt?: number
  task?: TimerTask
  /** The day whose first 3 hours this block counts towards. */
  planDate?: string
}

const MINUTE = 60_000

export const PHASE_LABEL: Record<Phase, string> = {
  focus: 'Focus',
  shortBreak: 'Short break',
  longBreak: 'Long break',
}

export const durationOf = (phase: Phase, settings: PomodoroSettings) =>
  MINUTE *
  (phase === 'focus'
    ? settings.focusMinutes
    : phase === 'shortBreak'
      ? settings.shortBreakMinutes
      : settings.longBreakMinutes)

export const idleTimer = (settings: PomodoroSettings): TimerState => ({
  phase: 'focus',
  status: 'idle',
  durationMs: durationOf('focus', settings),
  cycleCount: 0,
})

/**
 * Away from focus for longer than a long break is as good as one, so the next
 * block begins a new row: no long break after a night's sleep or a lunch.
 */
function rowAt(
  state: TimerState,
  settings: PomodoroSettings,
  at: number,
): number {
  const underway =
    state.phase === 'focus' &&
    (state.status === 'running' || state.status === 'paused')
  const rested =
    state.focusEndedAt !== undefined &&
    at - state.focusEndedAt >= durationOf('longBreak', settings)
  return !underway && rested ? 0 : state.cycleCount
}

export function start(
  state: TimerState,
  settings: PomodoroSettings,
  at: number,
  link: { task?: TimerTask; planDate?: string },
): TimerState {
  const durationMs = durationOf('focus', settings)
  return {
    phase: 'focus',
    status: 'running',
    durationMs,
    endsAt: at + durationMs,
    startedAt: at,
    cycleCount: rowAt(state, settings, at),
    task: link.task,
    planDate: link.planDate,
  }
}

export function pause(state: TimerState, at: number): TimerState {
  if (state.status !== 'running' || state.endsAt === undefined) return state
  const { endsAt, ...rest } = state
  return { ...rest, status: 'paused', remainingMs: Math.max(0, endsAt - at) }
}

/** Carries on from a pause, or begins the phase that is waiting for a tap. */
export function resume(
  state: TimerState,
  settings: PomodoroSettings,
  at: number,
): TimerState {
  if (state.status !== 'paused' && state.status !== 'waiting') return state
  const { remainingMs, ...rest } = state
  return {
    ...rest,
    cycleCount: rowAt(state, settings, at),
    status: 'running',
    endsAt: at + (remainingMs ?? state.durationMs),
    startedAt: state.startedAt ?? at,
  }
}

function move(
  state: TimerState,
  settings: PomodoroSettings,
  at: number,
  cycleCount: number,
  auto: boolean,
): TimerState {
  const phase: Phase =
    state.phase !== 'focus'
      ? 'focus'
      : cycleCount >= settings.longBreakEvery
        ? 'longBreak'
        : 'shortBreak'
  const durationMs = durationOf(phase, settings)
  return {
    phase,
    status: auto ? 'running' : 'waiting',
    durationMs,
    ...(auto && { endsAt: at + durationMs, startedAt: at }),
    // The long break clears the row of pomodoros for the next round.
    cycleCount: state.phase === 'longBreak' ? 0 : cycleCount,
    focusEndedAt: state.phase === 'focus' ? at : state.focusEndedAt,
    // The next focus block stays on the same task.
    task: state.task,
    planDate: state.planDate,
  }
}

/** A phase ran its full length. */
export function finish(
  state: TimerState,
  settings: PomodoroSettings,
  at: number,
): TimerState {
  const focus = state.phase === 'focus'
  return move(
    state,
    settings,
    at,
    state.cycleCount + (focus ? 1 : 0),
    focus ? settings.autoStartBreaks : settings.autoStartFocus,
  )
}

/** Moves on without the phase counting as finished. */
export const skip = (
  state: TimerState,
  settings: PomodoroSettings,
  at: number,
): TimerState => move(state, settings, at, state.cycleCount, false)

/**
 * The task the timer is on got done. Its focus block ends there, keeping the
 * row of pomodoros; a break runs on, with nothing left to go back to.
 */
export function taskDone(
  state: TimerState,
  settings: PomodoroSettings,
  at: number,
): TimerState {
  if (state.phase === 'focus')
    return {
      ...idleTimer(settings),
      cycleCount: state.cycleCount,
      focusEndedAt: at,
    }
  const { task, planDate, ...rest } = state
  return rest
}

/** The time left at `at`, never below zero. */
export function remainingAt(state: TimerState, at: number) {
  if (state.status === 'running' && state.endsAt !== undefined)
    return Math.max(0, state.endsAt - at)
  return state.remainingMs ?? state.durationMs
}

/** How much of a focus block was worked; pauses never count. */
export const focusedMs = (state: TimerState, at: number) =>
  state.phase === 'focus' && state.status !== 'waiting' && state.status !== 'idle'
    ? state.durationMs - remainingAt(state, at)
    : 0

/** Blocks shorter than this are false starts, not focus time. */
export const MIN_SESSION_MS = MINUTE

const FIRST_HOURS = 180

/**
 * How many pomodoros the first 3 hours take. The block is 3 hours on the
 * clock, breaks included, so it counts the focus blocks that start inside it.
 */
export function firstHoursPomos(settings: PomodoroSettings) {
  let elapsed = 0
  let pomos = 0
  while (elapsed < FIRST_HOURS) {
    pomos++
    elapsed += settings.focusMinutes
    elapsed +=
      pomos % settings.longBreakEvery === 0
        ? settings.longBreakMinutes
        : settings.shortBreakMinutes
  }
  return pomos
}

/** A slower reply than this says too little about the server's clock. */
const MAX_SYNC_ROUND_TRIP_MS = 5000

/**
 * Server time minus the device's, from one round trip. A request can sit for
 * minutes while the connection is down, so slow replies are not trusted. Each
 * reply is only good to within half its round trip: a quicker one replaces the
 * estimate, and a slower one only if the two can't both be right, which means
 * the device's clock really did change.
 */
export function syncedOffset(
  current: { offset: number; roundTrip: number } | null,
  sent: number,
  received: number,
  server: number,
) {
  const roundTrip = received - sent
  if (roundTrip < 0 || roundTrip > MAX_SYNC_ROUND_TRIP_MS) return null
  const offset = server - (sent + received) / 2
  if (
    !current ||
    roundTrip < current.roundTrip ||
    Math.abs(offset - current.offset) > (roundTrip + current.roundTrip) / 2
  )
    return { offset, roundTrip }
  return current
}

/** `24:59`, or `1:04:59` for a focus block of an hour or more. */
export function clock(ms: number) {
  const total = Math.ceil(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = String(total % 60).padStart(2, '0')
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`
}

/** `45m`, `3h` or `12h 30m`. */
export function hoursAndMinutes(minutes: number) {
  const rounded = Math.round(minutes)
  const hours = Math.floor(rounded / 60)
  const rest = rounded % 60
  if (!hours) return `${rest}m`
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}
