import type { DesktopShell } from '../../../web/src/types/desktop'

export type DesktopUser = { id: string; name: string; email: string }

/** What the renderer can ask of the main process. */
export type DesktopApi = DesktopShell & {
  signIn: () => Promise<{ ok: true } | { ok: false; error: string }>
  signOut: () => Promise<void>
  /** A fresh Convex JWT for the stored session, or null when signed out. */
  convexToken: (forceRefresh: boolean) => Promise<string | null>
  hasSession: () => Promise<boolean>
  /** Who the stored session belongs to; null when offline or signed out. */
  user: () => Promise<DesktopUser | null>
}
