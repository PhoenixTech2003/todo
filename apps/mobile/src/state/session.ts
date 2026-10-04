import { observable, syncState, when } from '@legendapp/state'
import { useValue } from '@legendapp/state/react'
import { persisted } from './storage'

/**
 * The signed-in account, kept on the device so the local replica opens
 * offline and so the widget task knows whose data to read.
 */
export const session$ = observable(
  persisted<{ userId: string | null }>({
    initial: { userId: null },
    persist: { name: 'todo-session-v1' },
  }),
)
const persistence$ = syncState(session$)

export function useLocalUserId() {
  return useValue(session$.userId)
}

export async function setLocalUserId(userId: string | null) {
  session$.get()
  await when(persistence$.isPersistLoaded)
  session$.userId.set(userId)
}

export async function getLocalUserId() {
  session$.get()
  await when(persistence$.isPersistLoaded)
  return session$.userId.peek()
}
