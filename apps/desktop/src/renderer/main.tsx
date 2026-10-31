import './styles.css'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { ConvexQueryClient } from '@convex-dev/react-query'
import { QueryClient, QueryClientProvider, notifyManager } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { routeTree } from '@/routeTree.gen'

notifyManager.setScheduler(window.requestAnimationFrame)
const convexQueryClient = new ConvexQueryClient(import.meta.env.VITE_CONVEX_URL, {
  expectAuth: true,
})
const queryClient: QueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryKeyHashFn: convexQueryClient.hashFn(),
      queryFn: convexQueryClient.queryFn(),
    },
  },
})
convexQueryClient.connect(queryClient)

// The web app's router (src/router.tsx), without its server-rendering half.
const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  context: { queryClient, convexQueryClient },
  defaultNotFoundComponent: () => <p>not found</p>,
  scrollRestoration: true,
  scrollToTopSelectors: ['window', '[data-scroll-restoration-id="app-content"]'],
  defaultViewTransition: true,
  defaultPreloadStaleTime: 0,
})

// Notifications open the page they are about.
window.desktop.onCommand((command) => {
  if (command.startsWith('open:')) void router.navigate({ href: command.slice(5) })
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
