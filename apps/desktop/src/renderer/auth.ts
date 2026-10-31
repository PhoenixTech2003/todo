import { observable } from '@legendapp/state'
import { useValue } from '@legendapp/state/react'
import { useCallback } from 'react'

/**
 * Whether this computer holds a session. The session token itself stays in
 * the main process; Convex gets short-lived JWTs through IPC.
 */
export const auth$ = observable({ loading: true, signedIn: false })

void window.desktop.hasSession().then((signedIn) => auth$.assign({ loading: false, signedIn }))

/** For ConvexProviderWithAuth. */
export function useDesktopAuth() {
  const { loading, signedIn } = useValue(auth$)
  // Convex gives up on an empty token for good, so while the session stands
  // (offline, or the server erroring) keep asking rather than answer empty.
  const fetchAccessToken = useCallback(async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => {
    for (let delay = 1000; ; delay = Math.min(delay * 2, 30_000)) {
      const token = await window.desktop.convexToken(forceRefreshToken)
      if (token) return token
      if (!(await window.desktop.hasSession())) {
        auth$.signedIn.set(false)
        return null
      }
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }, [])
  return { isLoading: loading, isAuthenticated: signedIn, fetchAccessToken }
}
