import { Text } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useValue } from '@legendapp/state/react'
import { Check, FolderOpen } from 'lucide-react-native'
import { Caption, SheetBody, SheetTitle } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useLocalQuery } from '@/state/hooks'
import { planLists$ } from '@/state/plan'

/** Picks the To-do list a brainstorming note sends its tasks to. */
export default function PlanList() {
  const { noteId, title } = useLocalSearchParams<{ noteId: string; title: string }>()
  const lists = useLocalQuery('GetUserListsForMove', { searchTerm: undefined })
  const current = useValue(planLists$[noteId])
  const theme = useTheme()
  const groups = new Map<string, typeof lists>()
  for (const list of lists)
    groups.set(list.workspaceTitle, [...(groups.get(list.workspaceTitle) ?? []), list])

  return (
    <SheetBody>
      <SheetTitle
        eyebrow="From Notes"
        title="Choose a list"
        subtitle={`Where “${title || 'Untitled'}” sends its tasks. Notes remembers it.`}
      />
      {lists.length === 0 && (
        <Text className="text-sm text-muted-foreground">
          You have no lists yet. Create a workspace and a list first.
        </Text>
      )}
      {[...groups].map(([workspace, items]) => (
        <View key={workspace} className="gap-3">
          <Caption className="mb-1 uppercase tracking-widest">{workspace}</Caption>
          {items.map((list) => (
            <Pressable
              key={list._id}
              accessibilityRole="button"
              accessibilityState={{ selected: current === list._id }}
              onPress={() => {
                planLists$[noteId].set(list._id)
                router.back()
              }}
              className="min-h-16 flex-row items-center gap-3 rounded-2xl border border-hairline bg-card px-5 py-4 active:bg-muted"
            >
              <FolderOpen size={17} color={theme.mutedForeground} />
              <Text className="flex-1 text-[15px] text-foreground">{list.title}</Text>
              {current === list._id && <Check size={17} color={theme.primary} />}
            </Pressable>
          ))}
        </View>
      ))}
    </SheetBody>
  )
}
