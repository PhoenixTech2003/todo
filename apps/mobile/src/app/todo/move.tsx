import { Text } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import { Check, FolderOpen, Inbox } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import type { LucideIcon } from 'lucide-react-native'
import { Caption, SearchBar, SheetBody, SheetTitle } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'

/** File a todo into a list, or back into the inbox. */
export default function MoveTodo() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const search$ = useObservable('')
  const searchTerm = useValue(search$).trim() || undefined
  const todo = useLocalQuery('getTodo', { todoId: id })
  const lists = useLocalQuery('GetUserListsForMove', { searchTerm })
  const move = useLocalMutation('moveTodoToList')

  const groups = new Map<string, typeof lists>()
  for (const list of lists) {
    const group = groups.get(list.workspaceTitle) ?? []
    group.push(list)
    groups.set(list.workspaceTitle, group)
  }
  const choose = (listId?: string, label = 'Inbox') =>
    move({ todoId: id, listId })
      .then(() => {
        router.back()
        showToast(`Moved to ${label}`)
      })
      .catch((error: Error) => showToast(error.message, 'error'))

  return (
    <SheetBody>
      <SheetTitle title="Move todo" subtitle={todo?.title} />
      <SearchBar value$={search$} placeholder="Search lists" />
      <Option
        icon={Inbox}
        label="Inbox"
        current={!todo?.listId}
        onPress={() => choose(undefined)}
      />
      {[...groups.entries()].map(([workspace, items]) => (
        <View key={workspace} className="gap-3">
          <Caption className="mb-1 uppercase tracking-widest">
            {workspace}
          </Caption>
          {items.map((list) => (
            <Option
              key={list._id}
              icon={FolderOpen}
              label={list.title}
              current={todo?.listId === list._id}
              onPress={() => choose(list._id, list.title)}
            />
          ))}
        </View>
      ))}
    </SheetBody>
  )
}

function Option({
  icon: Icon,
  label,
  current,
  onPress,
}: {
  icon: LucideIcon
  label: string
  current: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: current }}
      disabled={current}
      onPress={onPress}
      className="min-h-16 flex-row items-center gap-3 rounded-2xl border border-hairline bg-card px-5 py-4 active:bg-muted"
    >
      <Icon size={17} color={theme.mutedForeground} />
      <Text className="flex-1 text-[15px] text-foreground">{label}</Text>
      {current && <Check size={17} color={theme.primary} />}
    </Pressable>
  )
}
