import { betterAuth } from 'better-auth/minimal'
import { createClient } from '@convex-dev/better-auth'
import { convex } from '@convex-dev/better-auth/plugins'
import { expo } from '@better-auth/expo'
import { bearer, oneTimeToken } from 'better-auth/plugins'
import authConfig from './auth.config'
import { components } from './_generated/api'
import { query } from './_generated/server'
import authSchema from './betterAuth/schema'
import type { BetterAuthOptions } from 'better-auth/minimal'
import type { GenericCtx } from '@convex-dev/better-auth'
import type { DataModel } from './_generated/dataModel'

const siteUrl = process.env.SITE_URL!

export const createAuthOptions = (ctx: GenericCtx<DataModel>) => {
  return {
    // The web app proxies /api/auth/* and forwards its own host; the mobile
    // app calls the Convex site directly, so Google's callback returns to
    // whichever host started the sign-in.
    baseURL: {
      allowedHosts: [siteUrl, process.env.CONVEX_SITE_URL]
        .filter((url) => url !== undefined)
        .map((url) => new URL(url).host),
      fallback: siteUrl,
    },
    advanced: { trustedProxyHeaders: true },
    // The mobile app signs in through its deep-link scheme; development
    // builds served by Metro use exp://.
    trustedOrigins: ['todo://', 'exp://'],
    database: authComponent.adapter(ctx),
    // Configure simple, non-verified email/password to get started
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      },
    },

    plugins: [
      expo(),
      // The desktop app signs in by having the web app hand it a one-time
      // token, then keeps the session as a bearer token.
      oneTimeToken({ expiresIn: 3 }),
      bearer(),
      // The Convex plugin is required for Convex compatibility
      convex({ authConfig }),
    ],
  } satisfies BetterAuthOptions
}

// The component client has methods needed for integrating Convex with Better Auth,
// as well as helper methods for general use.
export const authComponent = createClient<DataModel, typeof authSchema>(
  components.betterAuth,
  {
    local: {
      schema: authSchema,
    },
  },
)

export const createAuth = (ctx: GenericCtx<DataModel>) => {
  return betterAuth(createAuthOptions(ctx))
}

// Example function for getting the current user
// Feel free to edit, omit, etc.
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    return await authComponent.getAuthUser(ctx)
  },
})
