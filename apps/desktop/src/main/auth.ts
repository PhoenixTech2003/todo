import { shell } from 'electron'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { clearSession, loadSession, saveSession } from './session'
import type { AddressInfo } from 'node:net'

const SITE = import.meta.env.VITE_CONVEX_SITE_URL
const WEB = import.meta.env.VITE_WEB_URL
const AUTH = `${SITE}/api/auth`
const SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000

const PAGE = (message: string) =>
  `<!doctype html><meta charset="utf-8"><title>Todo</title><body style="font-family:system-ui;background:#f4f4f2;color:#1f2124;display:grid;place-items:center;height:100vh;margin:0"><p style="font-size:18px">${message}</p></body>`

/**
 * Signs in through the browser: the web app (already signed in with Google)
 * approves this computer on /connect/desktop and hands back a one-time token
 * over localhost, which is exchanged here for a session of the app's own.
 */
export async function signIn(): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!SITE || !WEB) return { ok: false, error: 'Set VITE_CONVEX_SITE_URL and VITE_WEB_URL in apps/desktop/.env' }
  const state = randomBytes(24).toString('base64url')
  const token = await new Promise<string | null>((resolve) => {
    const server = createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://127.0.0.1')
      if (url.pathname !== '/callback') {
        response.writeHead(404).end()
        return
      }
      const ok = url.searchParams.get('state') === state && !!url.searchParams.get('token')
      response.writeHead(ok ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' })
      response.end(PAGE(ok ? 'Todo is connected. You can close this tab.' : 'That sign-in link didn’t match. Try again from the app.'))
      if (ok) finish(url.searchParams.get('token'))
    })
    const timer = setTimeout(() => finish(null), SIGN_IN_TIMEOUT_MS)
    function finish(value: string | null) {
      clearTimeout(timer)
      server.close()
      resolve(value)
    }
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo
      void shell.openExternal(`${WEB}/connect/desktop?port=${port}&state=${state}`)
    })
  })
  if (!token) return { ok: false, error: 'Sign-in timed out. Try again.' }
  const response = await fetch(`${AUTH}/one-time-token/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  })
  if (!response.ok) return { ok: false, error: 'The sign-in code expired. Try again.' }
  const body = (await response.json()) as { session?: { token?: string } }
  const session = response.headers.get('set-auth-token') ?? body.session?.token
  if (!session) return { ok: false, error: 'No session came back. Try again.' }
  await saveSession(session)
  cachedJwt = null
  return { ok: true }
}

let cachedJwt: { token: string; expires: number } | null = null

/** A Convex JWT for the stored session, refreshed shortly before it expires. */
export async function convexToken(forceRefresh: boolean) {
  if (!forceRefresh && cachedJwt && cachedJwt.expires > Date.now() + 60_000) return cachedJwt.token
  const session = await loadSession()
  if (!session || !SITE) return null
  try {
    const response = await fetch(`${AUTH}/convex/token`, { headers: { Authorization: `Bearer ${session}` } })
    if (response.status === 401) {
      // The session ended (signed out elsewhere or expired).
      await clearSession()
      cachedJwt = null
      return null
    }
    if (!response.ok) return usableCached(forceRefresh)
    const { token } = (await response.json()) as { token: string }
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as { exp?: number }
    cachedJwt = { token, expires: (payload.exp ?? 0) * 1000 }
    return token
  } catch {
    // Offline: the renderer keeps working from its local replica and asks again.
    return usableCached(forceRefresh)
  }
}

/** The cached JWT while it's still good; an expired one would only be rejected. */
function usableCached(forceRefresh: boolean) {
  return !forceRefresh && cachedJwt && cachedJwt.expires > Date.now() ? cachedJwt.token : null
}

export async function hasSession() {
  return !!(await loadSession())
}

export async function signOut() {
  const session = await loadSession()
  if (session && SITE)
    await fetch(`${AUTH}/sign-out`, { method: 'POST', headers: { Authorization: `Bearer ${session}`, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {})
  await clearSession()
  cachedJwt = null
}

/** Who the stored session belongs to; null when signed out or unreachable. */
export async function currentUser() {
  const session = await loadSession()
  if (!session || !SITE) return null
  try {
    const response = await fetch(`${AUTH}/get-session`, { headers: { Authorization: `Bearer ${session}` } })
    if (!response.ok) return null
    const body = (await response.json()) as { user?: { id: string; name: string; email: string } } | null
    return body?.user ?? null
  } catch {
    return null
  }
}
