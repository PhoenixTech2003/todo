import { PHASE_INK } from './use-focus'
import type { Phase } from '@todo/backend/convex/pomodoro/timer'
import { cn } from '@/lib/utils'

const TICKS = 60
const SIZE = 320
const CENTER = SIZE / 2
const RADIUS = 132
const TICK_OUTER = 152
const TICK_INNER = 145
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * The timer's face: a ring that empties as the phase runs, inside a bezel of
 * sixty ticks that go out one by one, like a kitchen timer winding down.
 */
export function FocusDial({
  phase,
  durationMs,
  remainingMs,
  running,
  children,
}: {
  phase: Phase
  durationMs: number
  remainingMs: number
  running: boolean
  children: React.ReactNode
}) {
  const ink = PHASE_INK[phase]
  const left = durationMs ? Math.min(1, remainingMs / durationMs) : 1
  const lit = Math.ceil(left * TICKS)
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[320px]">
      {/* A glow that breathes while time is passing. */}
      <div
        aria-hidden="true"
        className={cn(
          'absolute inset-[12%] rounded-full opacity-0 blur-3xl transition-opacity duration-700',
          running && 'animate-pulse opacity-25',
        )}
        style={{ background: ink }}
      />
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="relative size-full"
        aria-hidden="true"
      >
        {Array.from({ length: TICKS }, (_, i) => {
          const angle = (i / TICKS) * 2 * Math.PI - Math.PI / 2
          const major = i % 5 === 0
          const inner = major ? TICK_INNER - 3 : TICK_INNER
          return (
            <line
              key={i}
              x1={CENTER + Math.cos(angle) * inner}
              y1={CENTER + Math.sin(angle) * inner}
              x2={CENTER + Math.cos(angle) * TICK_OUTER}
              y2={CENTER + Math.sin(angle) * TICK_OUTER}
              stroke={i < lit ? ink : 'var(--hairline-strong)'}
              strokeWidth={major ? 2.5 : 1.5}
              strokeLinecap="round"
              className="transition-[stroke] duration-500"
            />
          )
        })}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke="var(--surface-sunken)"
          strokeWidth={10}
        />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke={ink}
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - left)}
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
          className="transition-[stroke-dashoffset] duration-1000 ease-linear"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-14 text-center">
        {children}
      </div>
    </div>
  )
}

/** A row of tomatoes: finished ones are filled, the one under way pulses. */
export function PomoBeads({
  done,
  total,
  active,
  label,
}: {
  done: number
  total: number
  active?: boolean
  label: string
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className="flex flex-wrap items-center justify-center gap-1.5"
    >
      {Array.from({ length: total }, (_, i) => (
        <Tomato
          key={i}
          filled={i < done}
          pulsing={!!active && i === done}
        />
      ))}
    </div>
  )
}

function Tomato({ filled, pulsing }: { filled: boolean; pulsing: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={cn(
        'size-5 transition-transform duration-300',
        filled && 'scale-110',
        pulsing && 'animate-pulse',
      )}
    >
      <circle
        cx="10"
        cy="11.5"
        r="7"
        fill={filled ? 'var(--primary)' : pulsing ? 'color-mix(in srgb, var(--primary) 30%, transparent)' : 'none'}
        stroke={filled || pulsing ? 'var(--primary)' : 'var(--hairline-strong)'}
        strokeWidth="1.5"
      />
      <path
        d="M10 5 L7 2.8 M10 5 L13 2.8 M10 5 L10 2"
        stroke={filled ? 'var(--chart-3)' : 'var(--hairline-strong)'}
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}
