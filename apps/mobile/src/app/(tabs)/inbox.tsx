import { Text } from '@/components/typography'
import { router } from 'expo-router'
import { ArrowDownLeft, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '@/lib/theme'
import {
  TodoFilterBar,
  useFilterArgs,
  useTodoFilters,
} from '@/components/todos/filters'
import { TodoSections } from '@/components/todos/todo-sections'
import { IconButton, Screen } from '@/components/ui'
import { useLocalQuery } from '@/state/hooks'

/** Todos that have not been filed into a list yet. */
export default function Inbox() {
  const theme = useTheme()
  const filters$ = useTodoFilters()
  const { args, status } = useFilterArgs(filters$)
  const overdue = useLocalQuery('GetInboxOverdueTodos', args)
  const pending = useLocalQuery('GetInboxPendingTodos', args)
  const completed = useLocalQuery('GetInboxCompletedTodos', args)
  const open = overdue.length + pending.length

  return (
    <Screen
      toolbar={<TodoFilterBar filters$={filters$} placeholder="Search inbox" />}
      title="Inbox"
      subtitle={open === 1 ? '1 open todo' : `${open} open todos`}
      actions={
        <IconButton
          icon={Plus}
          tone="primary"
          label="Add to inbox"
          onPress={() => router.push('/todo/edit')}
        />
      }
    >
      <View className="flex-row items-center gap-4 rounded-[24px] border border-hairline bg-card p-5">
        <View className="size-12 items-center justify-center rounded-full bg-primary/10">
          <ArrowDownLeft size={24} strokeWidth={1.5} color={theme.primary} />
        </View>
        <View className="flex-1 gap-1">
          <Text className="text-[19px] font-sans-semibold tracking-tight text-foreground">
            Get it out of your head.
          </Text>
          <Text className="text-[13px] leading-5 text-muted-foreground">
            Capture now. Find its place later.
          </Text>
        </View>
      </View>
      <TodoSections
        resetKey={args}
        overdue={overdue}
        pending={pending}
        completed={completed}
        status={status}
        showLocation={false}
        empty="Inbox zero. Capture something new with +."
      />
    </Screen>
  )
}
