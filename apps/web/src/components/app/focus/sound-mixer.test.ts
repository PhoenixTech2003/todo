// @vitest-environment jsdom
import { observable } from '@legendapp/state'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import {
  createMixer,
  sounds,
  useMixer,
  usePlayback,
} from '@todo/backend/focus-sounds'
import {
  DEFAULT_SETTINGS,
  idleTimer,
} from '@todo/backend/convex/pomodoro/timer'
import type { Mix } from '@todo/backend/focus-sounds'
import type { TimerState } from '@todo/backend/convex/pomodoro/timer'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const idle = idleTimer(DEFAULT_SETTINGS)
const running: TimerState = { ...idle, status: 'running' }

it('previews independent levels and restores the mix after silence', () => {
  const mixer = createMixer(observable<Mix>({ silent: false, levels: {} }))
  const controls = renderHook(() => useMixer(mixer))
  const player = renderHook(() => usePlayback(mixer, idle, 60000))
  expect(player.result.current).toEqual([])
  act(() => {
    for (const { id } of sounds) controls.result.current.toggle(id)
    controls.result.current.setLevel('rain', 12)
  })
  expect(player.result.current).toHaveLength(7)
  expect(player.result.current[0]).toEqual({ id: 'rain', volume: 0.12 })
  expect(player.result.current[1]).toEqual({ id: 'river', volume: 0.35 })
  act(() => controls.result.current.toggleSilence())
  expect(player.result.current).toEqual([])
  act(() => controls.result.current.toggleSilence())
  expect(player.result.current).toHaveLength(7)
  act(() => controls.result.current.setLevel('rain', 0))
  expect(player.result.current).toHaveLength(6)
  controls.unmount()
  expect(player.result.current).toEqual([])
})

it('keeps the mix through navigation, pauses, resumes, fades and stops for breaks', () => {
  vi.useFakeTimers()
  const mixer = createMixer(
    observable<Mix>({ silent: false, levels: { music: 60 } }),
  )
  const player = renderHook(({ timer, ms }) => usePlayback(mixer, timer, ms), {
    initialProps: { timer: running, ms: 60000 },
  })
  const controls = renderHook(() => useMixer(mixer))
  act(() => controls.result.current.setLevel('music', 75))
  controls.unmount()
  expect(player.result.current).toEqual([{ id: 'music', volume: 0.75 }])
  player.rerender({ timer: { ...running, status: 'paused' }, ms: 5000 })
  expect(player.result.current).toEqual([])
  player.rerender({ timer: running, ms: 3000 })
  act(() => vi.advanceTimersByTime(1600))
  expect(player.result.current[0].volume).toBeCloseTo(0.35)
  player.rerender({ timer: { ...running, phase: 'shortBreak' }, ms: 60000 })
  expect(player.result.current).toEqual([])
  player.rerender({ timer: running, ms: 60000 })
  expect(player.result.current).toEqual([{ id: 'music', volume: 0.75 }])
})
