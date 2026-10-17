import { httpAction } from '../_generated/server'
import { internal } from '../_generated/api'

/**
 * EAS calls this when a build finishes (`eas webhook:create --event BUILD`).
 * A finished Android APK is copied into storage, so the website's download
 * link outlives EAS's own, which expires.
 */

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

/** `sha1=<hex>` of the body, keyed with the webhook's secret, as EAS signs it. */
async function signature(secret: string, body: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  )
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(body),
  )
  return `sha1=${Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, '0')).join('')}`
}

/** Compares without stopping at the first difference. */
function same(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')

export const easBuild = httpAction(async (ctx, request) => {
  const secret = process.env.EAS_WEBHOOK_SECRET
  if (!secret) return json({ error: 'Not set up' }, 503)
  const body = await request.text()
  if (
    !same(
      request.headers.get('expo-signature') ?? '',
      await signature(secret, body),
    )
  )
    return json({ error: 'Bad signature' }, 401)

  let build: Record<string, unknown>
  try {
    build = JSON.parse(body) as Record<string, unknown>
  } catch {
    return json({ error: 'Send JSON' }, 400)
  }
  const artifacts = (build.artifacts ?? {}) as Record<string, unknown>
  const metadata = (build.metadata ?? {}) as Record<string, unknown>
  const buildUrl = text(artifacts.buildUrl)
  // Only an installable Android package: app bundles (.aab) are for the store.
  if (
    build.platform !== 'android' ||
    build.status !== 'finished' ||
    !buildUrl.endsWith('.apk')
  )
    return json({ ok: true, skipped: true })

  await ctx.scheduler.runAfter(0, internal.releases.actions.mirrorApk, {
    buildId: text(build.id),
    buildUrl,
    version: text(metadata.appVersion),
    buildNumber: text(metadata.appBuildVersion),
    runtimeVersion: text(metadata.runtimeVersion),
    profile: text(metadata.buildProfile),
    builtAt: Date.parse(text(build.completedAt)) || Date.now(),
    attempt: 0,
  })
  return json({ ok: true })
})
