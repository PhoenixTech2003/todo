import { useEffect, useState } from 'react'
import { useAction } from 'convex/react'
import { api } from './convex/_generated/api'
import type { FunctionReturnType } from 'convex/server'

export type WrapTrack = NonNullable<
  FunctionReturnType<typeof api.wrapped.music.track>
>

/** Songs already found, so reopening a wrap plays at once. */
const found = new Map<string, WrapTrack>()

/** The song for a wrap's story: undefined while looking, null if none. */
export function useWrapTrack(seed: string) {
  const find = useAction(api.wrapped.music.track)
  const [track, setTrack] = useState<WrapTrack | null | undefined>(() =>
    found.get(seed),
  )
  useEffect(() => {
    if (found.has(seed)) return setTrack(found.get(seed))
    let live = true
    find({ seed })
      .catch(() => null)
      .then((result) => {
        if (result) found.set(seed, result)
        if (live) setTrack(result)
      })
    return () => {
      live = false
    }
  }, [seed, find])
  return track
}
