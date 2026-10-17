import { v } from 'convex/values'
import { internalMutation } from '../_generated/server'
import { releaseFields } from './validators'

/**
 * Keeps a newly built APK as the release, and only the newest: older
 * releases and their files are removed, and a build that arrives after a
 * newer one is dropped.
 */
export const saveAndroidRelease = internalMutation({
  args: { ...releaseFields, storageId: v.id('_storage'), size: v.number() },
  returns: v.null(),
  handler: async (ctx, release) => {
    const latest = await ctx.db
      .query('androidReleases')
      .withIndex('by_builtAt')
      .order('desc')
      .first()
    if (
      latest &&
      (latest.buildId === release.buildId || latest.builtAt > release.builtAt)
    ) {
      await ctx.storage.delete(release.storageId)
      return null
    }
    await ctx.db.insert('androidReleases', release)
    for await (const older of ctx.db
      .query('androidReleases')
      .withIndex('by_builtAt', (q) => q.lt('builtAt', release.builtAt))) {
      await ctx.storage.delete(older.storageId)
      await ctx.db.delete(older._id)
    }
    return null
  },
})
