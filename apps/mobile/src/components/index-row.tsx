import { Text } from '@/components/typography'
import { showDialog } from '@/state/ui'
import { router } from 'expo-router'
import {
  ChevronRight,
  Folder,
  Layers,
  MoreHorizontal,
} from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from 'react-native-reanimated'
import type { Href } from 'expo-router'
import { openedAgo } from '@/lib/todo-time'
import { useTheme } from '@/lib/theme'

/**
 * A workspace or list on its index: title, a figure, and how long it has been
 * open. Rename and delete live behind the ⋯ button (or a long press).
 */
export function IndexRow({
  title,
  detail,
  createdAt,
  href,
  kind,
  onRename,
  onDelete,
}: {
  title: string
  detail: string
  createdAt: number
  href: Href
  kind: 'workspace' | 'list'
  onRename: () => void
  onDelete: () => void
}) {
  const theme = useTheme()
  const opened = openedAgo(createdAt)
  const menu = () =>
    showDialog(title, undefined, [
      { text: 'Rename', onPress: onRename },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          showDialog(
            `Delete ${title}?`,
            kind === 'workspace'
              ? 'Its lists and todos are deleted too. This cannot be undone.'
              : 'Its todos are deleted too. This cannot be undone.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: onDelete },
            ],
          ),
      },
      { text: 'Cancel', style: 'cancel' },
    ])
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(120)}
      layout={LinearTransition.duration(220)}
    >
      <Pressable
        onPress={() => router.push(href)}
        onLongPress={menu}
        className="flex-row items-center gap-3 rounded-[24px] border border-hairline bg-card py-5 pl-5 pr-3 active:bg-muted/60"
      >
        <View className="size-12 items-center justify-center rounded-2xl bg-muted">
          {kind === 'workspace' ? (
            <Layers size={22} strokeWidth={1.5} color={theme.mutedForeground} />
          ) : (
            <Folder size={22} strokeWidth={1.5} color={theme.mutedForeground} />
          )}
        </View>
        <View className="min-w-0 flex-1 gap-1.5">
          <Text
            numberOfLines={1}
            className="text-[17px] font-sans-semibold text-foreground"
          >
            {title}
          </Text>
          <Text className="text-[12px] text-muted-foreground">
            {detail} · {opened.short}
          </Text>
        </View>
        <Pressable
          onPress={menu}
          hitSlop={8}
          accessibilityLabel={`${title} options`}
          className="p-2"
        >
          <MoreHorizontal size={18} color={theme.mutedForeground} />
        </Pressable>
        <ChevronRight size={18} color={theme.mutedForeground} />
      </Pressable>
    </Animated.View>
  )
}
