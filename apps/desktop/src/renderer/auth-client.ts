import { useEffect, useState } from 'react'
import { auth$ } from './auth'
import type { DesktopUser } from '../shared/ipc'

/**
 * The desktop app's version of the web app's `@/lib/auth-client`. The session
 * lives in the main process, so these are the few calls the pages make, over
 * IPC. Offline there is no user, which the pages already handle.
 */
export const authClient = {
  useSession() {
    const [user, setUser] = useState<DesktopUser | null>()
    useEffect(() => {
      let current = true
      const load = () =>
        void window.desktop.user().then((value) => {
          if (current) setUser(value)
        })
      load()
      window.addEventListener('online', load)
      return () => {
        current = false
        window.removeEventListener('online', load)
      }
    }, [])
    return {
      data: user ? { user } : null,
      isPending: user === undefined,
      isRefetching: false,
    }
  },
  async signOut() {
    await window.desktop.signOut()
    auth$.signedIn.set(false)
    return { error: null }
  },
}
