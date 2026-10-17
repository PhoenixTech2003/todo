/// <reference types="vite/client" />
import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api, internal } from '../_generated/api'

const modules = import.meta.glob('/convex/**/*.*s')
const SECRET = 'a-webhook-secret-for-tests'
process.env.EAS_WEBHOOK_SECRET = SECRET

const sign = (body: string) =>
  `sha1=${createHmac('sha1', SECRET).update(body).digest('hex')}`

const build = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    id: 'build-1',
    platform: 'android',
    status: 'finished',
    artifacts: { buildUrl: 'https://expo.dev/artifacts/eas/one.apk' },
    metadata: {
      appVersion: '1.0.0',
      appBuildVersion: '3',
      buildProfile: 'preview',
    },
    completedAt: '2026-10-17T10:00:00.000Z',
    ...overrides,
  })

describe('the EAS build webhook', () => {
  it('refuses a body that was not signed with the secret', async () => {
    const t = convexTest(schema, modules)
    const body = build()
    const response = await t.fetch('/eas/build', {
      method: 'POST',
      body,
      headers: { 'expo-signature': 'sha1=0000' },
    })
    expect(response.status).toBe(401)
  })

  it('takes a signed Android APK and skips anything else', async () => {
    const t = convexTest(schema, modules)
    const post = (body: string) =>
      t.fetch('/eas/build', {
        method: 'POST',
        body,
        headers: { 'expo-signature': sign(body) },
      })
    expect(await (await post(build())).json()).toEqual({ ok: true })
    for (const skipped of [
      build({ platform: 'ios' }),
      build({ status: 'errored' }),
      build({
        artifacts: { buildUrl: 'https://expo.dev/artifacts/eas/one.aab' },
      }),
    ])
      expect(await (await post(skipped)).json()).toEqual({
        ok: true,
        skipped: true,
      })
  })
})

describe('android releases', () => {
  it('keeps only the newest build and its file', async () => {
    const t = convexTest(schema, modules)
    const save = async (buildId: string, builtAt: number) => {
      const storageId = await t.run((ctx) =>
        ctx.storage.store(new Blob([buildId])),
      )
      await t.mutation(internal.releases.mutations.saveAndroidRelease, {
        buildId,
        version: '1.0.0',
        buildNumber: buildId,
        runtimeVersion: '',
        profile: 'preview',
        builtAt,
        storageId,
        size: 1,
      })
      return storageId
    }
    const first = await save('first', 1)
    await save('second', 2)
    // A build that finishes late does not replace a newer one.
    const late = await save('late', 0)

    const latest = await t.query(api.releases.queries.latestAndroid, {})
    expect(latest?.buildNumber).toBe('second')
    expect(await t.run((ctx) => ctx.storage.getUrl(first))).toBeNull()
    expect(await t.run((ctx) => ctx.storage.getUrl(late))).toBeNull()
    expect(
      await t.run((ctx) => ctx.db.query('androidReleases').collect()),
    ).toHaveLength(1)
  })
})
