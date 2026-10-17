import { v } from 'convex/values'

/** What a release records about the EAS build it came from. */
export const releaseFields = {
  buildId: v.string(),
  version: v.string(),
  buildNumber: v.string(),
  runtimeVersion: v.string(),
  profile: v.string(),
  builtAt: v.number(),
}
