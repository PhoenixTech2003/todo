import { createContext, useContext, useEffect } from 'react'
import { AppState } from 'react-native'
import { useValue } from '@legendapp/state/react'
import { useConvex, useConvexAuth } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { useLocalUserId } from './session'
import { getReplica } from './replica'
import { network$ } from './network'
import type { AppReplica } from './replica'
import type { ReactNode } from 'react'
import { authClient } from '@/lib/auth-client'

export type SyncStatus =
  'offline' | 'signed-out' | 'syncing' | 'loading' | 'synced'

const Context = createContext<AppReplica | null>(null)
const StatusContext = createContext<SyncStatus>('synced')

export const useSyncStatus = () => useContext(StatusContext)

export function useReplica() {
  const store = useContext(Context)
  if (!store) throw new Error('The local replica is not ready')
  return store
}

export function ReplicaProvider({
  children,
  fallback,
}: {
  children: ReactNode
  fallback: ReactNode
}) {
  const { data } = authClient.useSession()
  const userId = useLocalUserId()

  // The root layout records the signed-in account; until it has, or while it
  // switches accounts, show the fallback.
  if (!userId || (data?.user.id && data.user.id !== userId)) return fallback
  return (
    <UserReplica key={userId} userId={userId} fallback={fallback}>
      {children}
    </UserReplica>
  )
}

function UserReplica({
  userId,
  children,
  fallback,
}: {
  userId: string
  children: ReactNode
  fallback: ReactNode
}) {
  const client = useConvex()
  const { isAuthenticated } = useConvexAuth()
  const { data } = authClient.useSession()
  const online = useValue(network$.connected)
  const store = getReplica(client, userId)

  useEffect(() => {
    const ready = online && isAuthenticated && data?.user.id === userId
    store.ready$.set(ready)
    if (!ready) return
    const refresh = () => store.refresh()
    const watch = client.watchQuery(api.sync.queries.head, {})
    const unsubscribe = watch.onUpdate(refresh)
    refresh()
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh()
    })
    return () => {
      store.ready$.set(false)
      unsubscribe()
      foreground.remove()
    }
  }, [client, store, userId, online, isAuthenticated, data?.user.id])

  useEffect(() => {
    const tick = () => store.clock$.set(Date.now())
    const timer = setInterval(tick, 30_000)
    // Timers pause in the background; catch up the moment the app returns.
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick()
    })
    return () => {
      clearInterval(timer)
      foreground.remove()
      store.dispose()
    }
  }, [store])

  const persisted = useValue(
    () =>
      store.state$.isPersistLoaded.get() &&
      store.intentSync$.isPersistLoaded.get(),
  )
  const loaded = useValue(
    () =>
      store.state$.isLoaded.get() ||
      Object.keys(store.records$.get()).length > 0,
  )
  // Edits not yet acknowledged by the server. Legend's own pending-set count
  // can leak when a set is cancelled or rejected, sticking the label.
  const pending = useValue(() =>
    Object.values(store.intents$.get()).some((intents) => !!intents?.length),
  )
  const status: SyncStatus = !online
    ? 'offline'
    : !isAuthenticated
      ? 'signed-out'
      : pending
        ? 'syncing'
        : !loaded
          ? 'loading'
          : 'synced'

  if (!persisted) return fallback
  return (
    <Context.Provider value={store}>
      <StatusContext.Provider value={status}>{children}</StatusContext.Provider>
    </Context.Provider>
  )
}
