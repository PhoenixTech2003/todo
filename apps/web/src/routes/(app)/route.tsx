import {
  Outlet,
  createFileRoute,
  redirect,
  useNavigate,
} from '@tanstack/react-router'
import { useCallback, useContext, useEffect, useState } from 'react'
import { useConvexAuth, useMutation } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { toast } from 'sonner'
import { LoaderCircle, LogOut } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { ReplicaProvider } from '@/state/provider'
import { WorkspaceFrame } from '@/components/app/dashboard/workspace-frame'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { ThemeSwitcher } from '@/components/ui/theme-switcher'
import { SyncIndicator } from '@/components/app/sync-indicator'
import { getLocalUserId, setLocalUserId } from '@/state/session'
import { FocusBridge, HeaderTimer } from '@/components/app/focus/focus-bridge'
import { StartFocusProvider } from '@/components/app/focus/start-focus'

export const Route = createFileRoute('/(app)')({
  beforeLoad: async ({ context, location }) => {
    const offlineSession =
      typeof window !== 'undefined' &&
      !navigator.onLine &&
      !!(await getLocalUserId())
    if (!context.isAuthenticated && !offlineSession) {
      throw redirect({ to: '/signup', search: { redirectUrl: location.href } })
    }
  },
  ssr: false,
  component: () => (
    <ReplicaProvider>
      <DashboardLayout />
    </ReplicaProvider>
  ),
})

export function DashboardLayout() {
  const Frame = useContext(WorkspaceFrame)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { isPending, isRefetching, data } = authClient.useSession()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const { isAuthenticated } = useConvexAuth()
  const ensurePlanSettings = useMutation(api.planner.mutations.ensureSettings)

  // The evening draft follows the time zone this device is in.
  useEffect(() => {
    if (!isAuthenticated) return
    void ensurePlanSettings({
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }).catch(() => {})
  }, [isAuthenticated, ensurePlanSettings])

  const handleSignOut = useCallback(async () => {
    if (!navigator.onLine) {
      toast.error('Connect to the internet to sign out securely')
      return
    }
    setIsSigningOut(true)
    const result = await authClient.signOut()
    if (result.error) {
      setIsSigningOut(false)
      toast.error('Failed to sign out')
      return
    }
    await setLocalUserId(null)
    queryClient.setQueryData(['auth', 'token'], null)
    void navigate({ to: '/', replace: true })
  }, [navigate, queryClient])

  if (isSigningOut) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-3 rounded-2xl border border-hairline bg-card px-5 py-4 text-sm text-muted-foreground shadow-[inset_0_1px_0_0_var(--edge-highlight),var(--elev-3)]">
          <LoaderCircle className="size-4 animate-spin text-primary" />
          Signing you out
        </div>
      </div>
    )
  }

  return (
    <>
      <FocusBridge />
      <StartFocusProvider>
        <Frame
          welcome={
            isPending || isRefetching ? (
              <span className="text-muted-foreground text-sm">Loading…</span>
            ) : (
              <p className="text-sm truncate text-muted-foreground">
                Welcome back,{' '}
                <span className="text-foreground font-medium">
                  {data?.user.name}
                </span>
              </p>
            )
          }
          tools={
            <>
              <HeaderTimer />
              <SyncIndicator />
              <ThemeSwitcher />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={handleSignOut}
                    className="text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors"
                    aria-label="Sign out"
                  >
                    <LogOut className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6}>
                  Sign out
                </TooltipContent>
              </Tooltip>
            </>
          }
        >
          <Outlet />
        </Frame>
      </StartFocusProvider>
    </>
  )
}
