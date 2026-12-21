import { useEffect, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { serverTime } from '@todo/backend/pomodoro'
import { PHASE_LABEL, clock } from '@todo/backend/convex/pomodoro/timer'
import { SoundPlayer } from './sound-player'
import { PHASE_INK, useEndFinishedTask, useFocus } from './use-focus'
import type { Phase } from '@todo/backend/convex/pomodoro/timer'
import { announce } from '@/lib/chime'
import { desktop } from '@/lib/desktop'

/** A phase that ended longer ago than this is old news on waking up. */
const STALE_MS = 60_000
const SEEN_PHASE = 'focus-last-chimed'
const SEEN_ALERT = 'desktop-alert-seen'

/**
 * Chimes when a phase ends, on the second and even offline, by counting down
 * here rather than waiting to hear from the server. Two windows of the app
 * can't both chime: the first to record the phase wins.
 */
export function FocusBridge() {
  const { timer, settings, remainingMs, pause, resume, stop } = useFocus()
  useEndFinishedTask()
  const running = timer?.status === 'running'
  const endsAt = timer?.endsAt
  const phase = timer?.phase
  const task = timer?.task?.title
  const sound = settings?.sound ?? true

  // A phase under way stays armed until its time is up, whatever the server
  // says meanwhile: its own update can arrive first. Only an earlier change of
  // plan (a pause, skip or stop) disarms it.
  const armed = useRef<{ endsAt: number; phase: Phase; task?: string }>(null)
  useEffect(() => {
    if (running && endsAt !== undefined && phase) armed.current = { endsAt, phase, task }
    else if (armed.current && serverTime() < armed.current.endsAt)
      armed.current = null
  }, [running, endsAt, phase, task])
  const chime = useRef(sound)
  chime.current = sound
  useEffect(() => {
    const check = setInterval(() => {
      const ended = armed.current
      if (!ended || serverTime() < ended.endsAt) return
      armed.current = null
      if (
        localStorage.getItem(SEEN_PHASE) === String(ended.endsAt) ||
        serverTime() - ended.endsAt > STALE_MS
      )
        return
      localStorage.setItem(SEEN_PHASE, String(ended.endsAt))
      announce(
        ended.phase === 'focus'
          ? {
              title: ended.task ? `Focus done · ${ended.task}` : 'Focus block done',
              body: 'Time for a break.',
              path: '/focus',
            }
          : {
              title: 'Break’s over',
              body: 'Ready for the next pomodoro?',
              path: '/focus',
            },
        chime.current,
      )
    }, 500)
    return () => clearInterval(check)
  }, [])

  // The tray shows the time left and answers its own menu.
  const on = !!timer && timer.status !== 'idle'
  const label = timer
    ? `${clock(remainingMs)} · ${PHASE_LABEL[timer.phase]}${task ? ` · ${task}` : ''}`
    : ''
  useEffect(() => {
    desktop?.setTray(on ? { label, running } : null)
  }, [on, label, running])
  const commands = useRef({ pause, resume, stop })
  commands.current = { pause, resume, stop }
  useEffect(
    () =>
      desktop?.onCommand((command) => {
        if (command === 'toggle-timer') {
          void (running ? commands.current.pause() : commands.current.resume())
        } else if (command === 'stop-timer') void commands.current.stop()
      }),
    [running],
  )
  return (
    <>
      <SoundPlayer timer={timer} remainingMs={remainingMs} />
      {desktop && <DesktopAlerts sound={sound} />}
    </>
  )
}

/** Reminders and plans reach the desktop through Convex, there being no push. */
function DesktopAlerts({ sound }: { sound: boolean }) {
  const alerts = useQuery(api.notifications.mutation.desktopAlerts, {})
  useEffect(() => {
    const latest = alerts?.at(0)
    if (!latest) return
    const seen = Number(localStorage.getItem(SEEN_ALERT) ?? 0)
    localStorage.setItem(SEEN_ALERT, String(latest._creationTime))
    // The first run starts from now rather than replaying the past.
    if (!seen) return
    for (const alert of [...alerts!].reverse())
      if (alert._creationTime > seen)
        announce(
          { title: alert.title, body: alert.body, path: pathOf(alert.data) },
          sound,
        )
  }, [alerts, sound])
  return null
}

function pathOf(data: Record<string, string>) {
  if (data.stoic) return '/stoic'
  if (data.wrapId) return `/wrapped?id=${data.wrapId}`
  if (data.date) return '/plan'
  if (data.habitId) return `/habits/${data.habitId}`
  if (data.todoId) return `/todos/${data.todoId}`
  return '/today'
}

/** The timer at a glance in the app's header, wherever you are. */
export function HeaderTimer() {
  const { timer, remainingMs } = useFocus()
  if (!timer || timer.status === 'idle') return null
  return (
    <Link
      to="/focus"
      className="flex items-center gap-2 rounded-full border border-hairline bg-card px-3 py-1 text-sm font-semibold tabular-nums shadow-elev-1 transition-colors hover:bg-muted"
      aria-label={`${PHASE_LABEL[timer.phase]}: ${clock(remainingMs)} left`}
    >
      <span
        className={`size-2 rounded-full ${timer.status === 'running' ? 'animate-pulse' : ''}`}
        style={{ background: PHASE_INK[timer.phase] }}
      />
      {clock(remainingMs)}
    </Link>
  )
}
