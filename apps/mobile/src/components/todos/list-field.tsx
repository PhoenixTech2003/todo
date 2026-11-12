import { Text } from '@/components/typography'
import * as Haptics from 'expo-haptics'
import { Check, ChevronDown, FolderOpen, Inbox } from 'lucide-react-native'
import {
  Dimensions,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  View,
} from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { useRef, useState } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Caption, SearchBar } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useLocalQuery } from '@/state/hooks'

const POPOVER_HEIGHT = 380

/**
 * Where a new todo is filed: the inbox ('') or a list. Collapsed it reads as
 * the current choice; tapping opens a searchable popover beside it.
 */
export function ListField({
  value$,
}: {
  value$: { get(): string; set(value: string): unknown }
}) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const value = useValue(() => value$.get())
  const search$ = useObservable('')
  const searchTerm = useValue(search$).trim() || undefined
  const all = useLocalQuery('GetUserListsForMove', {})
  const lists = useLocalQuery('GetUserListsForMove', { searchTerm })
  const trigger = useRef<View>(null)
  // Where the popover sits, measured from the trigger when it opens.
  const [anchor, setAnchor] = useState<{
    top: number
    left: number
    width: number
  } | null>(null)
  const current = all.find((list) => list._id === value)

  const groups = new Map<string, typeof lists>()
  for (const list of lists) {
    const group = groups.get(list.workspaceTitle) ?? []
    group.push(list)
    groups.set(list.workspaceTitle, group)
  }

  const open = () => {
    Keyboard.dismiss()
    trigger.current?.measureInWindow((x, y, width, height) => {
      const screen = Dimensions.get('window').height
      const below = screen - (y + height) - insets.bottom - 16
      // Below the field when it fits, otherwise above it.
      const top =
        below >= POPOVER_HEIGHT
          ? y + height + 6
          : Math.max(insets.top + 8, y - POPOVER_HEIGHT - 6)
      setAnchor({ top, left: x, width })
    })
  }
  const close = () => {
    setAnchor(null)
    search$.set('')
  }
  const choose = (listId: string) => {
    void Haptics.selectionAsync()
    value$.set(listId)
    close()
  }

  return (
    <View className="gap-3">
      <Caption className="uppercase tracking-widest">List</Caption>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityState={{ expanded: !!anchor }}
        accessibilityLabel={`List: ${current?.title ?? 'Inbox'}`}
        onPress={open}
        className="min-h-12 flex-row items-center gap-3 rounded-xl border bg-card px-4 py-3 active:bg-muted"
        style={{ borderColor: theme.controlBorder }}
      >
        {current ? (
          <FolderOpen size={16} color={theme.mutedForeground} />
        ) : (
          <Inbox size={16} color={theme.mutedForeground} />
        )}
        <Text numberOfLines={1} className="flex-1 text-[15px] text-foreground">
          {current ? `${current.workspaceTitle} / ${current.title}` : 'Inbox'}
        </Text>
        <ChevronDown size={16} color={theme.mutedForeground} />
      </Pressable>

      <Modal
        visible={!!anchor}
        transparent
        // Edge to edge, so its coordinates match the measured trigger's.
        statusBarTranslucent
        navigationBarTranslucent
        animationType="fade"
        onRequestClose={close}
      >
        <Pressable
          accessibilityLabel="Close"
          onPress={close}
          className="flex-1"
        />
        {anchor && (
          <View
            className="absolute gap-2 rounded-2xl border border-hairline bg-card p-2"
            style={{
              top: anchor.top,
              left: anchor.left,
              width: anchor.width,
              maxHeight: POPOVER_HEIGHT,
              shadowColor: '#000',
              shadowOpacity: 0.18,
              shadowRadius: 18,
              shadowOffset: { width: 0, height: 8 },
              elevation: 12,
            }}
          >
            <SearchBar value$={search$} placeholder="Search lists" />
            <ScrollView keyboardShouldPersistTaps="handled">
              {!searchTerm && (
                <Option
                  label="Inbox"
                  selected={!current}
                  onPress={() => choose('')}
                />
              )}
              {[...groups.entries()].map(([workspace, items]) => (
                <View key={workspace}>
                  <Caption className="px-3 pb-1 pt-3 uppercase tracking-widest">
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
              {searchTerm && lists.length === 0 && (
                <Text className="px-3 py-4 text-center text-[14px] text-muted-foreground">
                  No list matches “{searchTerm}”
                </Text>
              )}
            </ScrollView>
          </View>
        )}
      </Modal>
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
      className="min-h-11 flex-row items-center gap-3 rounded-xl px-3 py-2.5 active:bg-muted"
    >
      <Text numberOfLines={1} className="flex-1 text-[15px] text-foreground">
        {label}
      </Text>
      {selected && <Check size={16} color={theme.primary} />}
    </Pressable>
  )
}
