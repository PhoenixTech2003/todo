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

/**
 * Jamendo returns nothing at all when sent `order` (even its default) or
 * several `fuzzytags`, so neither is used. Each search is one attempt; the
 * last asks for nothing but the format, which has always answered.
 */
const ATTEMPTS = (offset: number): Array<Record<string, string>> => [
  { tags: 'electronic', vocalinstrumental: 'instrumental', durationbetween: '90_420', offset: String(offset) },
  { vocalinstrumental: 'instrumental', durationbetween: '90_420', offset: String(offset) },
  { vocalinstrumental: 'instrumental', durationbetween: '90_420' },
  {},
]
/** How far into the catalogue a wrap's search may start, for variety. */
const MAX_OFFSET = 500

/** Tracks for one attempt, or undefined if none came back. */
async function search(clientId: string, filters: Record<string, string>) {
  const params = new URLSearchParams({
    client_id: clientId,
    format: 'json',
    limit: String(POOL),
    audioformat: 'mp32',
    ...filters,
  })
  const response = await fetch(`${TRACKS}?${params.toString()}`)
  if (!response.ok) return { failure: `HTTP ${response.status}` }
  const body = (await response.json()) as {
    headers?: { status?: string; code?: number; error_message?: string }
    results?: Array<JamendoTrack>
  }
  const pool = (body.results ?? []).filter((t) => t.audio)
  return pool.length ? { pool } : { failure: JSON.stringify(body.headers) }
}

/** One song per wrap: the same wrap plays the same song while the pool holds. */
export const track = action({
  args: { seed: v.string() },
  returns: v.union(v.null(), trackValidator),
  handler: async (ctx, { seed }) => {
    const clientId = process.env.JAMENDO_CLIENT_ID
    if (!clientId || !(await ctx.auth.getUserIdentity())) return null
    try {
      let pool: Array<JamendoTrack> | undefined
      let failure = ''
      for (const filters of ATTEMPTS(hash(`offset-${seed}`) % MAX_OFFSET)) {
        const found = await search(clientId, filters)
        if (found.pool) {
          pool = found.pool
          break
        }
        failure = found.failure
      }
      if (!pool) {
        console.warn('Jamendo found no tracks', failure)
        return null
      }
      const pick = pool[hash(seed) % pool.length]
      return {
        id: String(pick.id),
        title: pick.name,
        artist: pick.artist_name,
        audio: pick.audio,
        page: `https://www.jamendo.com/track/${pick.id}`,
        license: pick.license_ccurl ?? '',
      }
    } catch (error) {
      console.warn('Jamendo could not be reached', String(error))
      return null
    }
  },
})
