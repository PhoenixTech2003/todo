import { useEffect, useRef } from 'react'
import { Outlet, createRootRouteWithContext, useRouteContext } from '@tanstack/react-router'
import { initTabSafeTimers } from '@vorthain/tab-safe-timers'
import { ThemeProvider } from 'next-themes'
import { ConvexProviderWithAuth, useConvex, useConvexAuth } from 'convex/react'
import type { ConvexQueryClient } from '@convex-dev/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { ThemeToaster } from '@/components/ui/theme-toaster'
import { useDesktopAuth } from '~/auth'
import { WorkspaceFrame } from '@/components/app/dashboard/workspace-frame'
import { CharacterProvider } from '~/island/CharacterPicker'
import { DesktopFrame } from '~/island/DesktopFrame'

/** The web app's root route, signed in through the main process. */
export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
  convexQueryClient: ConvexQueryClient
}>()({
  beforeLoad: async () => ({
    token: null,
    isAuthenticated: await window.desktop.hasSession(),
  }),
  component: Root,
})

function Root() {
  const { convexQueryClient } = useRouteContext({ from: Route.id })
  useEffect(() => {
    try {
      initTabSafeTimers()
    } catch {
      // Native timers are fine where the worker isn't available.
    }
  }, [])
  return (
    <ConvexProviderWithAuth client={convexQueryClient.convexClient} useAuth={useDesktopAuth}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <WorkspaceFrame.Provider value={DesktopFrame}>
          <CharacterProvider>
            <Outlet />
          </CharacterProvider>
        </WorkspaceFrame.Provider>
        <ThemeToaster />
        <ReloadIfStuckAfterSleep />
      </ThemeProvider>
    </ConvexProviderWithAuth>
  )
}

const RESUME_GRACE_MS = 15_000

/**
 * A long sleep can leave Convex disconnected, or with auth it has given up on
 * for good, until the page reloads. So after waking, if sync hasn't come back
 * on its own, reload; the local replica keeps the data on screen meanwhile.
 */
function ReloadIfStuckAfterSleep() {
  const convex = useConvex()
  const { isAuthenticated } = useConvexAuth()
  const authenticated = useRef(isAuthenticated)
  authenticated.current = isAuthenticated
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = window.desktop.onCommand((command) => {
      if (command !== 'resume') return
      clearTimeout(timer)
      timer = setTimeout(async () => {
        const stuck = !convex.connectionState().isWebSocketConnected || !authenticated.current
        if (stuck && navigator.onLine && (await window.desktop.hasSession())) location.reload()
      }, RESUME_GRACE_MS)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [convex])
  return null
}
