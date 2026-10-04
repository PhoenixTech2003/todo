import { ConvexReactClient } from 'convex/react'
import { AppState } from 'react-native'
import { network$ } from '@/state/network'

const url = process.env.EXPO_PUBLIC_CONVEX_URL
if (!url) throw new Error('Set EXPO_PUBLIC_CONVEX_URL (run `bunx convex dev`)')

/**
 * Convex recovers a dropped connection on the browser's `online` event or after
 * a minute without server messages. React Native has no such event, and
 * Android freezes timers while the app is in the background, so a socket the
 * OS dropped can look connected while nothing arrives. Track the sockets, and
 * close them when the app returns or the network does: Convex then reconnects,
 * re-authenticates and re-subscribes as it would after any disconnect.
 */
const sockets = new Set<WebSocket>()

class TrackedWebSocket extends WebSocket {
  constructor(url: string | URL, protocols?: string | Array<string>) {
    super(url, protocols)
    sockets.add(this)
    this.addEventListener('close', () => sockets.delete(this))
  }
}

export function restartConvexConnection() {
  for (const socket of sockets) socket.close()
}

/** Brief app switches keep the connection; longer absences refresh it. */
const STALE_AFTER_MS = 15_000
let backgroundedAt: number | null = null

AppState.addEventListener('change', (state) => {
  if (state === 'background') backgroundedAt = Date.now()
  if (state === 'active' && backgroundedAt !== null) {
    if (Date.now() - backgroundedAt > STALE_AFTER_MS) restartConvexConnection()
    backgroundedAt = null
  }
})

// Coming back from offline: whatever socket survived is likely dead.
network$.connected.onChange(({ value, getPrevious }) => {
  if (value && !getPrevious()) restartConvexConnection()
})

export const convex = new ConvexReactClient(url, {
  // Writes are committed to the local replica first; nothing is lost when the
  // app is backgrounded mid-request.
  unsavedChangesWarning: false,
  webSocketConstructor: TrackedWebSocket,
})
