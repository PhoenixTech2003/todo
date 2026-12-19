import { useEffect, useState } from 'react'
import { Hourglass, Pause, Play, Square } from 'lucide-react'
import {
  DEFAULT_SETTINGS,
  PHASE_LABEL,
  clock,
  finish,
  idleTimer,
  pause,
  remainingAt,
  resume,
  start,
} from '@todo/backend/convex/pomodoro/timer'
import type { TimerState } from '@todo/backend/convex/pomodoro/timer'

export function Timer({
  timer,
  remainingMs,
  onToggle,
  onStop,
}: {
  timer?: TimerState
  remainingMs: number
  onToggle: () => void
  onStop: () => void
}) {
  const running = timer?.status === 'running'
  const label = running ? 'Pause' : timer?.status === 'paused' ? 'Resume' : 'Start'
  const phase = timer ? PHASE_LABEL[timer.phase] : 'Focus'
  return (
    <div className="isle-timer glass" title={timer?.task?.title}>
      <Hourglass className="gold" size={23} />
      <span>{timer ? clock(remainingMs) : '–:––'}</span>
      <button className="timer-toggle" disabled={!timer} onClick={onToggle}>
        {running ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
        {label} {phase.toLowerCase()}
      </button>
      {timer && timer.status !== 'idle' && (
        <button aria-label="Stop timer" onClick={onStop}>
          <Square size={15} fill="currentColor" />
        </button>
      )}
    </div>
  )
}

export function PreviewTimer() {
  const [timer, setTimer] = useState(() => idleTimer(DEFAULT_SETTINGS))
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!timer.endsAt) return
    const tick = setInterval(() => {
      const at = Date.now()
      setNow(at)
      if (remainingAt(timer, at) === 0) setTimer(finish(timer, DEFAULT_SETTINGS, at))
    }, 250)
    return () => clearInterval(tick)
  }, [timer])
  return (
    <Timer
      timer={timer}
      remainingMs={remainingAt(timer, now)}
      onStop={() => setTimer(idleTimer(DEFAULT_SETTINGS))}
      onToggle={() => {
        const at = Date.now()
        setNow(at)
        setTimer(
          timer.status === 'running'
            ? pause(timer, at)
            : timer.status === 'idle'
              ? start(timer, DEFAULT_SETTINGS, at, {})
              : resume(timer, DEFAULT_SETTINGS, at),
        )
      }}
    />
  )
}
