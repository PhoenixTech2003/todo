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
  return new URL('/today#island', origin).href
}
