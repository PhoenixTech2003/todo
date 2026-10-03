import { ConvexReactClient } from 'convex/react'

const url = process.env.EXPO_PUBLIC_CONVEX_URL
if (!url) throw new Error('Set EXPO_PUBLIC_CONVEX_URL (run `bunx convex dev`)')

export const convex = new ConvexReactClient(url, {
  // Writes are committed to the local replica first; nothing is lost when the
  // app is backgrounded mid-request.
  unsavedChangesWarning: false,
})
