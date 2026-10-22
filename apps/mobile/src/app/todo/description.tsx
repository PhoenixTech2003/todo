import { useMemo, useState } from 'react'
import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronDown } from 'lucide-react-native'
import { useQuery } from 'convex/react'
import { useValue } from '@legendapp/state/react'
import { api } from '@todo/backend/convex/_generated/api'
import DescriptionEditor from '@/components/todos/description-editor'
import { Text } from '@/components/typography'
import { Caption } from '@/components/ui'
import { useAppColorScheme, useTheme } from '@/lib/theme'
import { descriptionBridge } from '@/state/description'
import { useLocalQuery } from '@/state/hooks'
import { network$ } from '@/state/network'
import { useLocalUserId } from '@/state/session'

/** A todo's description, full screen: the Notes-style editor in a web view. */
export default function TodoDescriptionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const insets = useSafeAreaInsets()
  const theme = useTheme()
  const dark = useAppColorScheme() === 'dark'
  const todo = useLocalQuery('getTodo', { todoId: id })
  const userId = useLocalUserId()
  const online = useValue(network$.connected)
  const head = useQuery(api.descriptions.queries.head, { todoId: id })
  // The legacy text only seeds the document; later changes must not reopen it.
  const [legacy] = useState(() => todo?.description ?? '')
  const bridge = useMemo(
    () => (userId ? descriptionBridge(userId, id) : null),
    [userId, id],
  )
  const colors = useMemo(
    () => ({
      '--background': theme.background,
      '--foreground': theme.foreground,
      '--card': theme.card,
      '--popover': theme.card,
      '--muted': theme.muted,
      '--muted-foreground': theme.mutedForeground,
      '--border': theme.border,
      '--ring': theme.primary,
      '--primary': theme.primary,
      '--primary-foreground': theme.primaryForeground,
      '--destructive': theme.destructive,
    }),
    [theme],
  )

  return (
    <View
      className="flex-1 bg-card"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <View className="flex-row items-center gap-1 border-b border-hairline px-2 pb-2 pt-1">
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close description"
          hitSlop={8}
          className="size-11 items-center justify-center rounded-full active:bg-muted"
        >
          <ChevronDown size={22} color={theme.foreground} />
        </Pressable>
        <View className="flex-1 pr-4">
          <Caption className="uppercase tracking-widest">Description</Caption>
          <Text
            numberOfLines={1}
            className="font-sans-semibold text-base text-foreground"
          >
            {todo?.title ?? 'This todo is gone'}
          </Text>
        </View>
      </View>
      {todo && bridge ? (
        // Shrinks the web view to the space above the keyboard, where the
        // editor docks its tools.
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <DescriptionEditor
            key={id}
            legacy={legacy}
            head={head ?? null}
            online={online}
            dark={dark}
            colors={colors}
            load={bridge.load}
            save={bridge.save}
            pull={bridge.pull}
            push={bridge.push}
            dom={{ style: { flex: 1, backgroundColor: theme.card } }}
          />
        </KeyboardAvoidingView>
      ) : (
        <View className="p-5">
          <Text className="text-sm text-muted-foreground">
            It may have been deleted on another device.
          </Text>
        </View>
      )}
    </View>
  )
}
