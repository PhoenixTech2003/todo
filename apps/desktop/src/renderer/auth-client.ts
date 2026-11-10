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
      // Each load supersedes the last, so only the newest keeps retrying.
      let run = 0
      const load = async () => {
        const mine = ++run
        // Right after waking from sleep the network can be up before DNS or
        // Wi-Fi is, so the lookup fails. While a session stands, keep asking;
        // a null user here would keep sync off for good.
        for (let delay = 1000; ; delay = Math.min(delay * 2, 30_000)) {
          const value = await window.desktop.user()
          if (mine !== run) return
          if (value) return setUser(value)
          const signedIn = await window.desktop.hasSession()
          if (mine !== run) return
          setUser((previous) => (signedIn ? (previous ?? null) : null))
          if (!signedIn) return
          await new Promise((resolve) => setTimeout(resolve, delay))
          if (mine !== run) return
        }
      }
      void load()
      const reload = () => void load()
      window.addEventListener('online', reload)
      return () => {
        run++
        window.removeEventListener('online', reload)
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
