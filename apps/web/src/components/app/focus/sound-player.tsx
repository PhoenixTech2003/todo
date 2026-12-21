import { useEffect, useState } from 'react'
import { observable } from '@legendapp/state'
import { ObservablePersistLocalStorage } from '@legendapp/state/persist-plugins/local-storage'
import { synced } from '@legendapp/state/sync'
import { toast } from 'sonner'
import { createMixer, emptyMix, usePlayback } from '@todo/backend/focus-sounds'
import type { Mix, Sound } from '@todo/backend/focus-sounds'
import type { TimerState } from '@todo/backend/convex/pomodoro/timer'

export const mixer = createMixer(
  observable(
    synced<Mix>({
      initial: emptyMix,
      persist: { name: 'focus-sounds', plugin: ObservablePersistLocalStorage },
    }),
  ),
)

const tracks = import.meta.glob<string>(
  '../../../../../../assets/focus/*.mp3',
  {
    eager: true,
    query: '?url',
    import: 'default',
  },
)

export function SoundPlayer({
  timer,
  remainingMs,
}: {
  timer?: TimerState
  remainingMs: number
}) {
  const active = usePlayback(mixer, timer, remainingMs)
  return active.length ? <Playback active={active} /> : null
}

function Playback({ active }: { active: ReturnType<typeof usePlayback> }) {
  const [context, setContext] = useState<AudioContext>()
  useEffect(() => {
    const audio = new AudioContext()
    setContext(audio)
    // A timer can start on another device before this tab has been used.
    const resume = () => {
      if (audio.state === 'suspended') void audio.resume()
    }
    window.addEventListener('pointerdown', resume)
    window.addEventListener('keydown', resume)
    return () => {
      window.removeEventListener('pointerdown', resume)
      window.removeEventListener('keydown', resume)
      void audio.close()
    }
  }, [])
  return (
    context &&
    active.map(({ id, volume }) => (
      <Loop key={id} context={context} id={id} volume={volume} />
    ))
  )
}

function Loop({
  context,
  id,
  volume,
}: {
  context: AudioContext
  id: Sound
  volume: number
}) {
  const [gain] = useState(() => context.createGain())
  useEffect(() => {
    gain.gain.setTargetAtTime(volume, context.currentTime, 0.02)
  }, [context, gain, volume])
  useEffect(() => {
    const controller = new AbortController()
    const source = context.createBufferSource()
    source.loop = true
    source.connect(gain).connect(context.destination)
    const url = tracks[`../../../../../../assets/focus/${id}.mp3`]
    void fetch(url, { signal: controller.signal })
      .then((response) => response.arrayBuffer())
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => {
        if (controller.signal.aborted) return
        source.buffer = buffer
        source.start()
      })
      .catch(() => {
        if (!controller.signal.aborted)
          toast.error('Could not load the focus sound.')
      })
    return () => {
      controller.abort()
      if (source.buffer) source.stop()
      source.disconnect()
      gain.disconnect()
    }
  }, [context, gain, id])
  return null
}
