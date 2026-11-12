import { Text } from '@/components/typography'
import * as Haptics from 'expo-haptics'
import { Check, ChevronDown, FolderOpen, Inbox } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useValue } from '@legendapp/state/react'
import { useState } from 'react'
import { Caption } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useLocalQuery } from '@/state/hooks'

/**
 * Where a new todo is filed: the inbox ('') or a list. Collapsed it reads as
 * the current choice; tapping opens every list, grouped by workspace.
 */
export function ListField({
  value$,
}: {
  value$: { get(): string; set(value: string): unknown }
}) {
  const theme = useTheme()
  const value = useValue(() => value$.get())
  const lists = useLocalQuery('GetUserListsForMove', {})
  const [open, setOpen] = useState(false)
  const current = lists.find((list) => list._id === value)

  const groups = new Map<string, typeof lists>()
  for (const list of lists) {
    const group = groups.get(list.workspaceTitle) ?? []
    group.push(list)
    groups.set(list.workspaceTitle, group)
  }
  const choose = (listId: string) => {
    void Haptics.selectionAsync()
    value$.set(listId)
    setOpen(false)
  }

  return (
    <View className="gap-3">
      <Caption className="uppercase tracking-widest">List</Caption>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`List: ${current?.title ?? 'Inbox'}`}
        onPress={() => setOpen(!open)}
        className="min-h-12 flex-row items-center gap-3 rounded-xl border bg-card px-4 py-3 active:bg-muted"
        style={{ borderColor: theme.controlBorder }}
      >
        {current ? (
          <FolderOpen size={16} color={theme.mutedForeground} />
        ) : (
          <Inbox size={16} color={theme.mutedForeground} />
        )}
        <Text
          numberOfLines={1}
          className="flex-1 text-[15px] text-foreground"
        >
          {current
            ? `${current.workspaceTitle} / ${current.title}`
            : 'Inbox'}
        </Text>
        <ChevronDown
          size={16}
          color={theme.mutedForeground}
          style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}
        />
      </Pressable>
      {open && (
        <View className="gap-2">
          <Option
            label="Inbox"
            selected={!current}
            onPress={() => choose('')}
          />
          {[...groups.entries()].map(([workspace, items]) => (
            <View key={workspace} className="gap-2">
              <Caption className="mt-1 uppercase tracking-widest">
                {workspace}
              </Caption>
              {items.map((list) => (
                <Option
                  key={list._id}
                  label={list.title}
                  selected={list._id === value}
                  onPress={() => choose(list._id)}
                />
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

function Option({
  label,
  selected,
  onPress,
}: {
  label: string
  selected: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className="min-h-11 flex-row items-center gap-3 rounded-xl px-4 py-2.5 active:bg-muted"
    >
      <Text numberOfLines={1} className="flex-1 text-[15px] text-foreground">
        {label}
      </Text>
      {selected && <Check size={16} color={theme.primary} />}
    </Pressable>
  )
}
