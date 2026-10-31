import { useEffect } from 'react'
import { Outlet, createRootRouteWithContext, useRouteContext } from '@tanstack/react-router'
import { initTabSafeTimers } from '@vorthain/tab-safe-timers'
import { ThemeProvider } from 'next-themes'
import { ConvexProviderWithAuth } from 'convex/react'
import type { ConvexQueryClient } from '@convex-dev/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { ThemeToaster } from '@/components/ui/theme-toaster'
import { useDesktopAuth } from '~/auth'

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
        <Outlet />
        <ThemeToaster />
      </ThemeProvider>
    </ConvexProviderWithAuth>
  )
}
