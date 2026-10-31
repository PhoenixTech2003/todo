import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import { phaseInk } from './use-focus'
import type { Phase } from '@todo/backend/convex/pomodoro/timer'
import type { ReactNode } from 'react'
import { useTheme } from '@/lib/theme'

const AnimatedCircle = Animated.createAnimatedComponent(Circle)
const TICKS = 60
const SIZE = 300
const CENTER = SIZE / 2
const RADIUS = 122
const TICK_OUTER = 142
const TICK_INNER = 135
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

/**
 * The timer's face: a ring that empties as the phase runs, inside a bezel of
 * sixty ticks that go out one by one, like a kitchen timer winding down.
 */
export function FocusDial({
  phase,
  durationMs,
  remainingMs,
  size = SIZE,
  children,
}: {
  phase: Phase
  durationMs: number
  remainingMs: number
  size?: number
  children: ReactNode
}) {
  const theme = useTheme()
  const ink = phaseInk(theme, phase)
  const left = durationMs ? Math.min(1, remainingMs / durationMs) : 1
  const lit = Math.ceil(left * TICKS)
  const reduced = useReducedMotion()
  const progress = useSharedValue(left)
  useEffect(() => {
    progress.value = reduced
      ? left
      : withTiming(left, { duration: 1000, easing: Easing.linear })
  }, [left, progress, reduced])
  const ring = useAnimatedProps(() => ({
    strokeDashoffset: CIRCUMFERENCE * (1 - progress.value),
  }))
  return (
    <View
      className="items-center justify-center self-center"
      style={{ width: size, height: size }}
    >
      <Svg
        width={size}
        height={size}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        style={{ position: 'absolute' }}
      >
        {Array.from({ length: TICKS }, (_, i) => {
          const angle = (i / TICKS) * 2 * Math.PI - Math.PI / 2
          const major = i % 5 === 0
          const inner = major ? TICK_INNER - 3 : TICK_INNER
          return (
            <Line
              key={i}
              x1={CENTER + Math.cos(angle) * inner}
              y1={CENTER + Math.sin(angle) * inner}
              x2={CENTER + Math.cos(angle) * TICK_OUTER}
              y2={CENTER + Math.sin(angle) * TICK_OUTER}
              stroke={i < lit ? ink : theme.border}
              strokeWidth={major ? 2.5 : 1.5}
              strokeLinecap="round"
            />
          )
        })}
        <Circle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke={theme.sunken}
          strokeWidth={10}
        />
        <AnimatedCircle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          fill="none"
          stroke={ink}
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          animatedProps={ring}
          transform={`rotate(-90 ${CENTER} ${CENTER})`}
        />
      </Svg>
      {children}
    </View>
  )
}

/** A row of tomatoes: finished ones are filled, the one under way is tinted. */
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
  const theme = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={label}
      className="flex-row flex-wrap items-center justify-center gap-1.5"
    >
      {Array.from({ length: total }, (_, i) => {
        const filled = i < done
        const current = !!active && i === done
        return (
          <Svg key={i} width={22} height={22} viewBox="0 0 20 20">
            <Circle
              cx={10}
              cy={11.5}
              r={7}
              fill={
                filled
                  ? theme.primary
                  : current
                    ? `${theme.primary}4D`
                    : 'none'
              }
              stroke={filled || current ? theme.primary : theme.border}
              strokeWidth={1.5}
            />
            <Path
              d="M10 5 L7 2.8 M10 5 L13 2.8 M10 5 L10 2"
              stroke={filled ? theme.success : theme.border}
              strokeWidth={1.5}
              strokeLinecap="round"
            />
          </Svg>
        )
      })}
    </View>
  )
}
