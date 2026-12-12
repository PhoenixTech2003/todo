import { expoClient } from '@better-auth/expo/client'
import { convexClient } from '@convex-dev/better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'

export const authClient = createAuthClient({
  // Auth goes straight to the Convex site, which the backend accepts as a
  // second host beside the web app's, so sign-in doesn't depend on Vercel.
  // EXPO_PUBLIC_AUTH_URL can still route it through the web app instead.
  baseURL:
    process.env.EXPO_PUBLIC_AUTH_URL ?? process.env.EXPO_PUBLIC_CONVEX_SITE_URL,
  plugins: [
    expoClient({
      scheme: Constants.expoConfig?.scheme as string,
      storagePrefix: 'todo',
      storage: SecureStore,
    }),
    convexClient(),
  ],
})
