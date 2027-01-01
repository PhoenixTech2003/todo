// Better Auth rejects fragments on relative callbacks. Keep deep links intact
// by sending a fully qualified URL on the current web origin.
export function signInUrl(origin: string, redirectUrl?: string): string {
  const target = redirectUrl?.trim()
  if (target && (target.startsWith('/') || /^https?:/i.test(target))) {
    try {
      const url = new URL(target, origin)
      if (url.origin === origin && !url.username && !url.password) {
        return url.href
      }
    } catch {
      // A malformed destination should still allow sign-in.
    }
  }
  return new URL('/today', origin).href
}

const OLD_HOST = 'todo-henna-delta-73.vercel.app'
const SITE = 'https://todo.chiyembekezo.dev'

/**
 * Google always returns to the current domain, where the cookie that proves who
 * started the sign-in must already be. Installed desktop apps still open the old
 * address, so sign-in has to move before it starts or it fails with
 * `state_mismatch`. Returns where to go, or null when already in the right place.
 */
export function movedSignInPage(
  host: string,
  redirectUrl?: string,
): string | null {
  if (host !== OLD_HOST) return null
  const url = new URL('/signup', SITE)
  if (redirectUrl) url.searchParams.set('redirectUrl', redirectUrl)
  return url.href
}
