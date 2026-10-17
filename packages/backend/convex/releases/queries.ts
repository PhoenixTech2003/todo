import { v } from 'convex/values'
import { query } from '../_generated/server'

/** The Android app to download from the website; public, so anyone can install it. */
export const latestAndroid = query({
  args: {},
  returns: v.union(
    v.null(),
    v.object({
      url: v.string(),
      version: v.string(),
      buildNumber: v.string(),
      size: v.number(),
      builtAt: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const release = await ctx.db
      .query('androidReleases')
      .withIndex('by_builtAt')
      .order('desc')
      .first()
    const url = release ? await ctx.storage.getUrl(release.storageId) : null
    return release && url
      ? {
          url,
          version: release.version,
          buildNumber: release.buildNumber,
          size: release.size,
          builtAt: release.builtAt,
        }
      : null
  },
})
