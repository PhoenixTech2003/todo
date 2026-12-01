import { v } from 'convex/values'
import { action } from '../_generated/server'

/**
 * A song for a wrap's story, from Jamendo's free Creative Commons catalogue.
 * Their terms ask for the artist, Jamendo and a link to the track's page to
 * be credited, and forbid keeping the audio for offline play.
 */

const TRACKS = 'https://api.jamendo.com/v3.0/tracks/'
const POOL = 60

const trackValidator = v.object({
  id: v.string(),
  title: v.string(),
  artist: v.string(),
  /** Streams the song. */
  audio: v.string(),
  /** The track's page on Jamendo, for the credit. */
  page: v.string(),
  license: v.string(),
})

type JamendoTrack = {
  id: string
  name: string
  artist_name: string
  audio: string
  license_ccurl?: string
}

/** A whole number from a string, the same on every device. */
function hash(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Popular instrumentals of a few minutes, or undefined if none came back. */
async function search(clientId: string, filters: Record<string, string>) {
  // Spaces, not '+': URLSearchParams sends a '+' as %2B, which Jamendo reads
  // as part of one tag, while a space goes as the '+' it splits on.
  const params = new URLSearchParams({
    client_id: clientId,
    format: 'json',
    limit: String(POOL),
    vocalinstrumental: 'instrumental',
    durationbetween: '90_420',
    audioformat: 'mp32',
    order: 'popularity_month',
    ...filters,
  })
  const response = await fetch(`${TRACKS}?${params.toString()}`)
  if (!response.ok) {
    console.warn(`Jamendo answered ${response.status}`)
    return undefined
  }
  const body = (await response.json()) as {
    headers?: { status?: string; code?: number; error_message?: string }
    results?: Array<JamendoTrack>
  }
  const pool = (body.results ?? []).filter((t) => t.audio)
  if (pool.length) return pool
  console.warn('Jamendo found no tracks', JSON.stringify(body.headers))
  return undefined
}

/** One song per wrap: the same wrap plays the same song while the pool holds. */
export const track = action({
  args: { seed: v.string() },
  returns: v.union(v.null(), trackValidator),
  handler: async (ctx, { seed }) => {
    const clientId = process.env.JAMENDO_CLIENT_ID
    if (!clientId || !(await ctx.auth.getUserIdentity())) return null
    try {
      // Any of these tags; with none of them, any popular instrumental.
      const pool =
        (await search(clientId, { fuzzytags: 'upbeat happy chill electronic pop' })) ??
        (await search(clientId, {}))
      if (!pool) return null
      const pick = pool[hash(seed) % pool.length]
      return {
        id: String(pick.id),
        title: pick.name,
        artist: pick.artist_name,
        audio: pick.audio,
        page: `https://www.jamendo.com/track/${pick.id}`,
        license: pick.license_ccurl ?? '',
      }
    } catch {
      return null
    }
  },
})
