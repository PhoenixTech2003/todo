import { expoClient } from '@better-auth/expo/client'
import { convexClient } from '@convex-dev/better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'

export const authClient = createAuthClient({
  // Auth can go through the web app, which proxies /api/auth/* to Convex, so
  // Google's callback lands on the same domain as in the browser.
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
