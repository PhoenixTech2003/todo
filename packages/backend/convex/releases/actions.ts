'use node'

import { v } from 'convex/values'
import { internal } from '../_generated/api'
import { internalAction } from '../_generated/server'
import { releaseFields } from './validators'

const MAX_ATTEMPTS = 4

/** Downloads a finished APK from EAS and keeps it as the latest release. */
export const mirrorApk = internalAction({
  args: { ...releaseFields, buildUrl: v.string(), attempt: v.number() },
  returns: v.null(),
  handler: async (ctx, { buildUrl, attempt, ...release }) => {
    try {
      const response = await fetch(buildUrl)
      if (!response.ok) throw new Error(`EAS answered ${response.status}`)
      const apk = new Blob([await response.arrayBuffer()], {
        type: 'application/vnd.android.package-archive',
      })
      const storageId = await ctx.storage.store(apk)
      await ctx.runMutation(internal.releases.mutations.saveAndroidRelease, {
        ...release,
        storageId,
        size: apk.size,
      })
    } catch (error) {
      if (attempt + 1 >= MAX_ATTEMPTS) throw error
      await ctx.scheduler.runAfter(
        60_000 * 2 ** attempt,
        internal.releases.actions.mirrorApk,
        {
          ...release,
          buildUrl,
          attempt: attempt + 1,
        },
      )
    }
    return null
  },
})
