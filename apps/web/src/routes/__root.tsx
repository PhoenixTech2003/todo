import { useEffect } from 'react'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouteContext,
} from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { initTabSafeTimers } from '@vorthain/tab-safe-timers'
import { ThemeProvider } from 'next-themes'
import { createServerFn } from '@tanstack/react-start'
import { ConvexBetterAuthProvider } from '@convex-dev/better-auth/react'
import { waitOutOffline } from '@todo/backend/client'

import { hotkeysDevtoolsPlugin } from '@tanstack/react-hotkeys-devtools'
import appCss from '../styles.css?url'
import type { ConvexQueryClient } from '@convex-dev/react-query'
import type { QueryClient } from '@tanstack/react-query'
import type { AuthClient } from '@convex-dev/better-auth/react'
import { ThemeToaster } from '@/components/ui/theme-toaster'
import { authClient } from '@/lib/auth-client'
import { getToken } from '@/lib/auth-server'
import { getLocalUserId } from '@/state/session'

const getAuth = createServerFn({ method: 'GET' }).handler(async () => {
  return await getToken()
})

// With better-auth 1.6 the provider's AuthClient union types the session
// as never; at runtime it only needs the session and Convex token.
const convexAuthClient = waitOutOffline(authClient as unknown as AuthClient)

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
  convexQueryClient: ConvexQueryClient
}>()({
  ssr: false,
  shellComponent: RootDocument,
  // Server-rendered into the shell, so the first paint is the splash rather
  // than a blank page while the client bundle loads and auth resolves.
  pendingComponent: Splash,
  pendingMs: 0,
  head: () => ({
    scripts: [
      {
        src: 'https://feedlab.cloud/widget/166e4296-875c-4178-b528-83133f6a81fc.js',
      },
    ],
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'Todo · Your daily planner',
      },
      { name: 'description', content: 'Plan your day, build habits and make time for focused work with Todo.' },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'Todo · Your daily planner' },
      { property: 'og:title', content: 'Todo · Your daily planner' },
      {
        property: 'og:description',
        content: 'Plan your day, build habits and make time for focused work with Todo.',
      },
      { property: 'og:url', content: __SITE_URL__ },
      { property: 'og:image', content: `${__SITE_URL__}/og-image.png` },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'Todo task list and progress over an illustrated mountain lake' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [
      { rel: 'manifest', href: '/manifest.json' },
      {
        rel: 'stylesheet',
        href: appCss,
      },
      {
        rel: 'icon',
        type: 'image/png',
        href: '/favicon.png',
      },
    ],
  }),
  beforeLoad: async (ctx) => {
    if (typeof window === 'undefined')
      return { token: null, isAuthenticated: false }
    if (!navigator.onLine)
      return { token: null, isAuthenticated: !!(await getLocalUserId()) }
    let token: string | null
    let localSession = false
    try {
      token = await ctx.context.queryClient.ensureQueryData({
        queryKey: ['auth', 'token'],
        queryFn: async () => (await getAuth()) ?? null,
        staleTime: 60_000,
        revalidateIfStale: true,
      })
    } catch (error) {
      if (!(await getLocalUserId())) {
        throw error
      }
      token = null
      localSession = true
    }
    return {
      isAuthenticated: !!token || localSession,
      token,
    }
  },
  component: RootComponent,
})

function RootComponent() {
  const context = useRouteContext({ from: Route.id })

  useEffect(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(console.error)
    }
    try {
      initTabSafeTimers()
    } catch {
      // Tab-safe timers not available (e.g. worker unsupported); native timers used
    }
  }, [])

  return (
    <ConvexBetterAuthProvider
      client={context.convexQueryClient.convexClient}
      authClient={convexAuthClient}
      initialToken={context.token}
    >
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <Outlet />
        <ThemeToaster />
      </ThemeProvider>
    </ConvexBetterAuthProvider>
  )
}

// Applies the stored theme before first paint, matching next-themes' storage.
const themeScript = `try{var t=localStorage.getItem('theme');if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.classList.add(t);document.documentElement.style.colorScheme=t}catch(e){}`

function Splash() {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background"
      role="status"
      aria-label="Loading"
    >
      <img src="/favicon.png" alt="Todo" width={80} height={80} />
      <span className="h-0.5 w-12 animate-pulse rounded-full bg-primary/60" />
    </div>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <TanStackDevtools
          config={{
            position: 'bottom-right',
          }}
          plugins={[
            hotkeysDevtoolsPlugin(),
            {
              name: 'Tanstack Router',
              render: <TanStackRouterDevtoolsPanel />,
            },
          ]}
        />
        <Scripts />
      </body>
    </html>
  )
}
