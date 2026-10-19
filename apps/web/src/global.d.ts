import type { Id } from '@todo/backend/convex/_generated/dataModel'

declare global {
  // Set in vite.config.ts
  const __SITE_URL__: string
}

// In a global type definition file (e.g., types.d.ts or global.d.ts)
declare module '@tanstack/query-db-collection' {
  interface QueryCollectionMeta {
    // Add your custom properties here
    listId: Id<'lists'>
    workspaceId: Id<'workspace'>
  }
}
