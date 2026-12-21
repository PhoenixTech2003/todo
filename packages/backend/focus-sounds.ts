import { observable } from '@legendapp/state'
import { useValue } from '@legendapp/state/react'
import { useEffect, useState } from 'react'
import type { Observable } from '@legendapp/state'
import type { TimerState } from './convex/pomodoro/timer'

export const sounds = [
  { id: 'rain', label: 'Gentle rain' },
  { id: 'river', label: 'Flowing river' },
  { id: 'forest', label: 'Forest ambience' },
  { id: 'brown', label: 'Brown noise' },
  { id: 'pink', label: 'Pink noise' },
  { id: 'white', label: 'White noise' },
  { id: 'music', label: 'Soft instrumental' },
] as const

export type Sound = (typeof sounds)[number]['id']
export type Mix = {
  silent: boolean
  levels: Partial<Record<Sound, number>>
}

export const emptyMix: Mix = { silent: false, levels: {} }

export function hasSound(mix: Mix) {
  return sounds.some(({ id }) => (mix.levels[id] ?? 0) > 0)
}

// A preview lives only as long as the mixer is open. Only the mix is persisted.
export function createMixer(mix$: Observable<Mix>) {
  const preview$ = observable(false)

  function setLevel(id: Sound, value: number) {
    const level = Math.max(0, Math.min(100, Math.round(value)))
    const mix = mix$.peek()
    mix$.set({
      silent: level === 0 && mix.silent,
      levels: { ...mix.levels, [id]: level },
    })
    preview$.set(true)
  }

  function toggleSilence() {
    mix$.silent.toggle()
    preview$.set(true)
  }

  function stopPreview() {
    preview$.set(false)
  }

  return { mix$, preview$, setLevel, toggleSilence, stopPreview }
}

export function useMixer(mixer: ReturnType<typeof createMixer>) {
  const mix = useValue(mixer.mix$)
  useEffect(() => mixer.stopPreview, [mixer])
  const selected = hasSound(mix)
  return {
    levels: mix.levels,
    selected,
    silent: mix.silent || !selected,
    toggleSilence: mixer.toggleSilence,
    setLevel: mixer.setLevel,
    toggle: (id: Sound) => mixer.setLevel(id, mix.levels[id] ? 0 : 35),
  }
}

export function usePlayback(
  mixer: ReturnType<typeof createMixer>,
  timer: TimerState | undefined,
  remainingMs: number,
) {
  const mix = useValue(mixer.mix$)
  const preview = useValue(mixer.preview$)
  const running = timer?.phase === 'focus' && timer.status === 'running'
  useEffect(() => {
    if (running) mixer.stopPreview()
  }, [mixer, running, preview])

  // Only tick more often than the clock during the final fade.
  const [fade, setFade] = useState(1)
  const fading = running && remainingMs <= 3000 && !mix.silent && hasSound(mix)
  useEffect(() => {
    if (!fading) return
    const end = Date.now() + remainingMs
    const tick = () => setFade(Math.max(0, (end - Date.now()) / 3000))
    tick()
    const interval = setInterval(tick, 80)
    return () => clearInterval(interval)
  }, [fading, remainingMs])

  if (mix.silent || (!running && !preview)) return []
  return sounds.flatMap(({ id }) => {
    const volume = ((mix.levels[id] ?? 0) / 100) * (fading ? fade : 1)
    return volume > 0 ? [{ id, volume }] : []
  })
}
