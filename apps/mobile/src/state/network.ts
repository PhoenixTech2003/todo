import { observable } from '@legendapp/state'
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network'
import { AppState } from 'react-native'
import type { NetworkState } from 'expo-network'

/**
 * Whether the device has a network connection.
 *
 * Android cuts a sleeping app's network and may not report it coming back,
 * so the listener alone can leave the app "offline" for good after the
 * screen turns off. The state is re-read whenever the app returns to the
 * foreground, and every few seconds while it still looks offline. Only
 * `isConnected` counts: Android's reachability probe often stays stale.
 */
export const network$ = observable({ connected: true })

const apply = (state: NetworkState) =>
  network$.connected.set(state.isConnected !== false)

export function refreshNetwork() {
  getNetworkStateAsync()
    .then(apply)
    .catch(() => {})
}

addNetworkStateListener(apply)
refreshNetwork()

const RECHECK_MS = 3_000
let recheck: ReturnType<typeof setInterval> | undefined

function watchWhileOffline() {
  clearInterval(recheck)
  recheck = undefined
  if (AppState.currentState !== 'active' || network$.connected.peek()) return
  recheck = setInterval(refreshNetwork, RECHECK_MS)
}

network$.connected.onChange(watchWhileOffline)
AppState.addEventListener('change', (state) => {
  if (state === 'active') refreshNetwork()
  watchWhileOffline()
})
