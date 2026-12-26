import '../global.css'

import { ConvexBetterAuthProvider } from '@convex-dev/better-auth/react'
import { waitOutOffline } from '@todo/backend/client'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import type { AuthClient } from '@convex-dev/better-auth/react'
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter'
import { Marcellus_400Regular } from '@expo-google-fonts/marcellus'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { AppBridges } from '@/components/app-bridges'
import { Overlays } from '@/components/overlays'
import { authClient } from '@/lib/auth-client'
import { convex } from '@/lib/convex'
import { palette } from '@/lib/palette'
import { useAppColorScheme, useTheme } from '@/lib/theme'
import { ReplicaProvider } from '@/state/provider'
import { startThemePreference } from '@/state/preferences'
import { setLocalUserId, useLocalUserId } from '@/state/session'

void SplashScreen.preventAutoHideAsync()
startThemePreference()
// The provider's AuthClient union does not account for the Expo plugin's
// client type; at runtime it only needs the session and Convex token.
const convexAuthClient = waitOutOffline(authClient as unknown as AuthClient)

export default function RootLayout() {
  const scheme = useAppColorScheme()
  const [fontsLoaded] = useFonts({
    InterRegular: Inter_400Regular,
    InterMedium: Inter_500Medium,
    InterSemiBold: Inter_600SemiBold,
    InterBold: Inter_700Bold,
    // The Stoic challenge's inscription face.
    Marcellus: Marcellus_400Regular,
  })
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme
  const colors = palette[scheme]

  if (!fontsLoaded) return null
  return (
    <KeyboardProvider>
      <ConvexBetterAuthProvider
        client={convex}
        authClient={convexAuthClient}
      >
        <ThemeProvider
          value={{
            ...base,
            colors: {
              ...base.colors,
              primary: colors.primary,
              background: colors.background,
              card: colors.card,
              text: colors.foreground,
              border: colors.border,
            },
          }}
        >
          <StatusBar style="auto" />
          <Session>
            <RootStack />
          </Session>
          <Overlays />
        </ThemeProvider>
      </ConvexBetterAuthProvider>
    </KeyboardProvider>
  )
}

/**
 * The local session decides what is reachable, so a signed-in device opens
 * straight into its replica even when offline.
 */
function Session({ children }: { children: ReactNode }) {
  const userId = useLocalUserId()
  const { data } = authClient.useSession()
  // Record the account as soon as Better Auth has a session, so a fresh
  // sign-in opens the app; signing out clears it in the account sheet.
  useEffect(() => {
    if (data?.user.id) void setLocalUserId(data.user.id)
  }, [data?.user.id])
  const splash = <HideSplash />
  if (!userId)
    return (
      <>
        {children}
        {splash}
      </>
    )
  return (
    <ReplicaProvider fallback={null}>
      {children}
      <AppBridges />
      {splash}
    </ReplicaProvider>
  )
}

function HideSplash() {
  useEffect(() => {
    void SplashScreen.hideAsync()
  }, [])
  return null
}

const sheetOptions = {
  presentation: 'formSheet',
  sheetGrabberVisible: true,
  sheetCornerRadius: 24,
  sheetExpandsWhenScrolledToEdge: true,
  sheetInitialDetentIndex: 0,
  sheetLargestUndimmedDetentIndex: 'none',
} as const

function RootStack() {
  const signedIn = !!useLocalUserId()
  const theme = useTheme()
  const sheet = {
    ...sheetOptions,
    contentStyle: { backgroundColor: theme.card },
  }
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="todo/[id]"
          options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
        <Stack.Screen
          name="note-task"
          options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
        <Stack.Screen
          name="habit/[id]"
          options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
        <Stack.Screen
          name="todo/description"
          options={{ presentation: 'fullScreenModal' }}
        />
        <Stack.Screen
          name="todo/edit"
          options={{ ...sheet, sheetAllowedDetents: [0.85, 1] }}
        />
        <Stack.Screen
          name="todo/silence"
          options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
        <Stack.Screen
          name="todo/move"
          options={{ ...sheet, sheetAllowedDetents: [0.6, 1] }}
        />
        <Stack.Screen
          name="subtask"
          options={{ ...sheet, sheetAllowedDetents: [0.7, 1] }}
        />
        <Stack.Screen
          name="habit-new"
          options={{ ...sheet, sheetAllowedDetents: [0.85, 1] }}
        />
        <Stack.Screen
          name="slip"
          options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
        <Stack.Screen
          name="name"
          options={{ ...sheet, sheetAllowedDetents: [0.4, 1] }}
        />
        <Stack.Screen
          name="reminder"
          options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
        <Stack.Screen
          name="account"
          options={{ ...sheet, sheetAllowedDetents: [0.6, 1] }}
        />
        <Stack.Screen name="plan" />
        <Stack.Screen name="stoic" />
        <Stack.Screen name="focus" />
        <Stack.Screen name="focus-stats" />
        <Stack.Screen
          name="focus-sounds"
          options={{ ...sheet, sheetAllowedDetents: [0.9, 1] }}
        />
        <Stack.Screen
          name="focus-settings"
          options={{ ...sheet, sheetAllowedDetents: [0.85, 1] }}
        />
        <Stack.Screen
          name="focus-record"
          options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
        <Stack.Screen
          name="focus-task"
          options={{ ...sheet, sheetAllowedDetents: [1] }}
        />
        <Stack.Screen name="focus-quotes" />
        <Stack.Screen
          name="focus-quote"
          options={{ ...sheet, sheetAllowedDetents: [0.85, 1] }}
        />
        <Stack.Screen name="wrapped/index" />
        <Stack.Screen
          name="wrapped/[id]"
          options={{ presentation: 'fullScreenModal', animation: 'fade' }}
        />
        <Stack.Screen
          name="plan-choose"
          options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
        <Stack.Screen
          name="plan-list"
          options={{ ...sheet, sheetAllowedDetents: [0.75, 1] }}
        />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  )
}
