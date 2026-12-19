import { Text } from '@/components/typography'
import { useObservable, useValue } from '@legendapp/state/react'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Path } from 'react-native-svg'
import { Logo } from '@/components/logo'
import { IconButton, Caption } from '@/components/ui'
import { authClient } from '@/lib/auth-client'
import { useTheme } from '@/lib/theme'
import { showToast } from '@/state/ui'

/** Google sign-in, reached from the welcome page. */
export default function SignIn() {
  const insets = useSafeAreaInsets()
  const theme = useTheme()
  const pending$ = useObservable(false)
  const pending = useValue(pending$)

  const signIn = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    pending$.set(true)
    // The Expo plugin opens Google in an auth session and stores the session
    // in SecureStore; the root layout notices and opens the app.
    const { error } = await authClient.signIn.social({
      provider: 'google',
      callbackURL: '/island',
    })
    pending$.set(false)
    if (error) showToast(error.message ?? 'Sign-in failed', 'error')
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{
        flexGrow: 1,
        paddingHorizontal: 28,
        paddingTop: insets.top + 16,
        paddingBottom: insets.bottom + 20,
      }}
    >
      <IconButton
        icon={ChevronLeft}
        label="Back"
        className="-ml-2"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace('/')
        }
      />

      <View className="flex-1 justify-center gap-10 py-12">
        <Animated.View entering={FadeInDown.duration(450)} className="gap-8">
          <View className="size-20 items-center justify-center rounded-[26px] bg-foreground">
            <Logo size={40} top={theme.background} bottom={theme.primary} />
          </View>
          <View className="gap-3">
            <Caption className="font-sans-semibold uppercase tracking-[3px] text-primary">
              Welcome
            </Caption>
            <Text className="text-[42px] font-sans-medium leading-[46px] tracking-[-1.5px] text-foreground">
              Welcome{'\n'}back.
            </Text>
            <Text className="max-w-[310px] text-[15px] leading-6 text-muted-foreground">
              Your tasks, plans, and habits, together again. Continue with
              Google to sign in or create your account.
            </Text>
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).duration(450)}>
          <Pressable
            onPress={signIn}
            disabled={pending}
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            className="h-14 flex-row items-center justify-center gap-3 rounded-[20px] border border-hairline bg-card active:opacity-70"
            style={{
              shadowColor: '#2B211A',
              shadowOpacity: 0.08,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 4 },
              elevation: 2,
            }}
          >
            {pending ? (
              <ActivityIndicator color={theme.foreground} />
            ) : (
              <GoogleMark />
            )}
            <Text className="text-[16px] font-sans-semibold text-foreground">
              {pending ? 'Opening Google…' : 'Continue with Google'}
            </Text>
          </Pressable>
        </Animated.View>
      </View>

      <Caption className="text-center text-[10px]">
        © {new Date().getFullYear()} Todo
      </Caption>
    </ScrollView>
  )
}

/** Google's "G", as its brand guidelines require on sign-in buttons. */
function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  )
}
