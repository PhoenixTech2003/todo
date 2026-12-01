/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from 'vitest'
import { convexTest } from 'convex-test'
import schema from '../schema'
import { api } from '../_generated/api'

const modules = import.meta.glob('/convex/**/*.*s')

const results = [1, 2, 3].map((id) => ({
  id: String(id),
  name: `Song ${id}`,
  artist_name: `Artist ${id}`,
  audio: `https://audio/${id}.mp3`,
  license_ccurl: 'http://creativecommons.org/licenses/by/3.0/',
}))

describe('wrap music', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('plays nothing without a Jamendo key or a signed-in person', async () => {
    const t = convexTest(schema, modules)
    const user = t.withIdentity({ subject: 'me' })
    expect(await user.action(api.wrapped.music.track, { seed: 'week-x' })).toBeNull()
    vi.stubEnv('JAMENDO_CLIENT_ID', 'key')
    expect(await t.action(api.wrapped.music.track, { seed: 'week-x' })).toBeNull()
  })

  it('picks the same credited song for the same wrap', async () => {
    vi.stubEnv('JAMENDO_CLIENT_ID', 'key')
    const fetch = vi.fn(async () =>
      Response.json({ headers: { status: 'success' }, results }),
    )
    vi.stubGlobal('fetch', fetch)
    const user = convexTest(schema, modules).withIdentity({ subject: 'me' })
    const first = await user.action(api.wrapped.music.track, { seed: 'month-2026-11-01' })
    const again = await user.action(api.wrapped.music.track, { seed: 'month-2026-11-01' })
    expect(again).toEqual(first)
    expect(first?.page).toBe(`https://www.jamendo.com/track/${first?.id}`)
    expect(String(fetch.mock.calls[0])).toContain('client_id=key')
  })

  it('stays quiet when Jamendo fails', async () => {
    vi.stubEnv('JAMENDO_CLIENT_ID', 'key')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })))
    const user = convexTest(schema, modules).withIdentity({ subject: 'me' })
    expect(await user.action(api.wrapped.music.track, { seed: 'year-2026' })).toBeNull()
  })
})

describe('wrap music search', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('never sends order or fuzzytags, and loosens the search until something answers', async () => {
    vi.stubEnv('JAMENDO_CLIENT_ID', 'key')
    const empty = () => Response.json({ headers: {}, results: [] })
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(empty())
      .mockResolvedValueOnce(empty())
      .mockResolvedValueOnce(Response.json({ headers: {}, results }))
    vi.stubGlobal('fetch', fetch)
    const user = convexTest(schema, modules).withIdentity({ subject: 'me' })
    expect(await user.action(api.wrapped.music.track, { seed: 's' })).not.toBeNull()
    const urls = fetch.mock.calls.map((call) => String(call[0]))
    expect(urls).toHaveLength(3)
    expect(urls[0]).toContain('tags=electronic')
    expect(urls.join()).not.toMatch(/order=|fuzzytags=/)
    expect(urls[2]).not.toContain('offset=')
})
})
