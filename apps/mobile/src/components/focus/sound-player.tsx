import { observable } from '@legendapp/state'
import { useAudioPlayer } from 'expo-audio'
import { useEffect } from 'react'
import { createMixer, emptyMix, usePlayback } from '@todo/backend/focus-sounds'
import type { Mix, Sound } from '@todo/backend/focus-sounds'
import type { TimerState } from '@todo/backend/convex/pomodoro/timer'
import { persisted } from '@/state/storage'

export const mixer = createMixer(
  observable(
    persisted<Mix>({
      initial: emptyMix,
      persist: { name: 'focus-sounds' },
    }),
  ),
)

const tracks = {
  rain: require('../../../../../assets/focus/rain.mp3'),
  river: require('../../../../../assets/focus/river.mp3'),
  forest: require('../../../../../assets/focus/forest.mp3'),
  brown: require('../../../../../assets/focus/brown.mp3'),
  pink: require('../../../../../assets/focus/pink.mp3'),
  white: require('../../../../../assets/focus/white.mp3'),
  music: require('../../../../../assets/focus/music.mp3'),
}

export function SoundPlayer({
  timer,
  remainingMs,
}: {
  timer?: TimerState
  remainingMs: number
}) {
  const active = usePlayback(mixer, timer, remainingMs)
  return active.map(({ id, volume }) => (
    <Loop key={id} id={id} volume={volume} />
  ))
}

// Expo releases the native player when its layer leaves the mix.
function Loop({ id, volume }: { id: Sound; volume: number }) {
  const player = useAudioPlayer(tracks[id])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- Native player property
    player.volume = volume
  }, [player, volume])
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- Native player property
    player.loop = true
    player.play()
  }, [player])
  return null
}
