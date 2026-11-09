import { Text } from '@/components/typography'
import { useMutation } from 'convex/react'
import { format } from 'date-fns'
import Constants from 'expo-constants'
import * as Updates from 'expo-updates'
import {
  Bot,
  Download,
  LayoutGrid,
  LogOut,
  UserRound,
  RefreshCw,
  Volume2,
} from 'lucide-react-native'
import { Platform, Share, View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { api } from '@todo/backend/convex/_generated/api'
import {
  Button,
  Docket,
  DocketHeader,
  Caption,
  Segmented,
  SheetBody,
} from '@/components/ui'
import { authClient } from '@/lib/auth-client'
import { sendTestNotification } from '@/notifications'
import { useReplica, useSyncStatus } from '@/state/provider'
import { preferences$ } from '@/state/preferences'
import { setLocalUserId } from '@/state/session'
import { showToast, ui$ } from '@/state/ui'
import { useTheme } from '@/lib/theme'
import { fetchLatestUpdate, updatesActive } from '@/updates'
import { signedOutProps } from '@/widgets/agenda'
import { pinTodayWidget, publishTodayWidget } from '@/widgets/today'

/** The MCP server AI agents connect to; see packages/backend/convex/mcp.ts. */
const MCP_URL = `${process.env.EXPO_PUBLIC_CONVEX_SITE_URL}/mcp`

const STATUS_COPY = {
  synced: 'Everything is saved to the cloud.',
  syncing: 'Sending your latest changes…',
  loading: 'Fetching your data…',
  offline:
    "Changes are saved on this device and will sync when you're back online.",
  'signed-out':
    'Changes are saved on this device. Sign in again to resume sync.',
} as const

export default function Account() {
  const theme = useTheme()
  const { data } = authClient.useSession()
  const store = useReplica()
  const status = useSyncStatus()
  const errors = useValue(store.errors$)
  const unregister = useMutation(
    api.notifications.mutation.unregisterExpoPushToken,
  )
  const signingOut$ = useObservable(false)
  const syncing$ = useObservable(false)
  const syncing = useValue(syncing$)
  const signingOut = useValue(signingOut$)
  const error = Object.values(errors)[0]

  const syncNow = async () => {
    syncing$.set(true)
    try {
      await store.syncNow()
      showToast('Synced with the cloud')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Sync failed', 'error')
    } finally {
      syncing$.set(false)
    }
  }

  const signOut = async () => {
    if (status === 'offline') {
      showToast('Connect to the internet to sign out securely', 'error')
      return
    }
    signingOut$.set(true)
    const token = ui$.pushToken.peek()
    if (token) await unregister({ token }).catch(() => {})
    const result = await authClient.signOut()
    if (result.error) {
      signingOut$.set(false)
      showToast('Failed to sign out', 'error')
      return
    }
    // The account's local data and pending edits stay on the device for the
    // next sign-in, as on the web.
    ui$.pushToken.set(null)
    publishTodayWidget(signedOutProps)
    await setLocalUserId(null)
  }

  return (
    <SheetBody>
      <View className="items-center gap-3 py-4">
        <View className="size-20 items-center justify-center rounded-[28px] bg-primary/10">
          <UserRound size={32} strokeWidth={1.5} color={theme.primary} />
        </View>
        <Text className="text-[28px] font-sans-semibold tracking-tight text-foreground">
          {data?.user.name ?? 'Your account'}
        </Text>
        {data?.user.email ? <Caption>{data.user.email}</Caption> : null}
      </View>

      <Docket>
        <DocketHeader label="Appearance" />
        <View className="gap-3 p-4">
          <Segmented
            value$={preferences$.theme}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
          <Text className="text-sm leading-5 text-muted-foreground">
            System follows your phone’s setting. The sun and moon button in the
            header switches between light and dark.
          </Text>
        </View>
      </Docket>

      <Docket>
        <DocketHeader label="Sync" />
        <View className="gap-3 p-4">
          <Text className="text-sm leading-5 text-foreground">
            {STATUS_COPY[status]}
          </Text>
          {error ? (
            <Text className="text-sm text-destructive">
              Sync needs attention: {error}
            </Text>
          ) : null}
          <Button
            label={syncing ? 'Syncing…' : 'Sync now'}
            icon={RefreshCw}
            variant="outline"
            size="sm"
            disabled={syncing || status === 'offline' || status === 'signed-out'}
            onPress={syncNow}
          />
        </View>
      </Docket>

      <Docket>
        <DocketHeader label="Reminders" />
        <View className="gap-3 p-4">
          <Text className="text-sm leading-5 text-muted-foreground">
            When a todo with a due time passes, you get a nudge with the Todo
            alert tone — and a pop-up if the app is open.
          </Text>
          <Button
            label="Play a test reminder"
            icon={Volume2}
            variant="outline"
            size="sm"
            onPress={() =>
              sendTestNotification().catch((e: Error) =>
                showToast(e.message, 'error'),
              )
            }
          />
        </View>
      </Docket>

      <Docket>
        <DocketHeader label="Home screen" />
        <View className="gap-3 p-4">
          <Text className="text-sm leading-5 text-muted-foreground">
            {Platform.OS === 'ios'
              ? 'Long-press your home screen, tap Edit › Add Widget and pick Daily Overview to see your daily progress.'
              : 'Add Daily Overview to see your progress and plan your day from your home screen.'}
          </Text>
          {Platform.OS === 'android' && (
            <Button
              label="Add Daily Overview widget"
              icon={LayoutGrid}
              variant="outline"
              size="sm"
              onPress={() =>
                pinTodayWidget().then(
                  (ok) =>
                    !ok &&
                    showToast(
                      'Your launcher does not support adding widgets from apps',
                    ),
                )
              }
            />
          )}
        </View>
      </Docket>

      <Docket>
        <DocketHeader label="AI agents" />
        <View className="gap-3 p-4">
          <Text className="text-sm leading-5 text-muted-foreground">
            Add this URL as a connector in Claude, ChatGPT or Cursor to let it
            run your tasks, habits and plans. You approve it in your browser,
            and can disconnect it there under AI agents.
          </Text>
          <Text selectable className="text-sm text-foreground">
            {MCP_URL}
          </Text>
          <Button
            label="Share URL"
            icon={Bot}
            variant="outline"
            size="sm"
            onPress={() => void Share.share({ message: MCP_URL })}
          />
        </View>
      </Docket>

      <AppVersion />

      <Button
        label={signingOut ? 'Signing out…' : 'Sign out'}
        icon={LogOut}
        variant="outline"
        disabled={signingOut}
        onPress={signOut}
      />
    </SheetBody>
  )
}

/** What this install is running, and a way to fetch the latest OTA update. */
function AppVersion() {
  const checking$ = useObservable(false)
  const checking = useValue(checking$)
  const running = Updates.isEmbeddedLaunch
    ? 'Built into this install'
    : `${Updates.updateId?.slice(0, 8)}${
        Updates.createdAt
          ? ` · ${format(Updates.createdAt, 'd MMM, HH:mm')}`
          : ''
      }`

  const check = async () => {
    checking$.set(true)
    try {
      const ready = await fetchLatestUpdate()
      showToast(
        ready
          ? 'Update downloaded — restart to use it'
          : 'You’re on the latest version',
      )
    } catch (error) {
      showToast((error as Error).message, 'error')
    } finally {
      checking$.set(false)
    }
  }

  return (
    <Docket>
      <DocketHeader label="App version" />
      <View className="gap-3 p-4">
        <View className="gap-1">
          <Text className="text-sm text-foreground">
            Version {Constants.expoConfig?.version} ·{' '}
            {Updates.channel ?? 'development'}
          </Text>
          <Caption>
            Update: {updatesActive ? running : 'loaded from Metro'}
          </Caption>
        </View>
        {updatesActive && (
          <Button
            label={checking ? 'Checking…' : 'Check for updates'}
            icon={Download}
            variant="outline"
            size="sm"
            disabled={checking}
            onPress={check}
          />
        )}
      </View>
    </Docket>
  )
}
