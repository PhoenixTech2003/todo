import { router, useLocalSearchParams } from 'expo-router'
import { ListX, Plus } from 'lucide-react-native'
import {
  TodoFilterBar,
  useFilterArgs,
  useTodoFilters,
} from '@/components/todos/filters'
import { TodoSections } from '@/components/todos/todo-sections'
import { NoteTasksSection } from '@/components/todos/note-tasks-section'
import { useNoteListTasks } from '@/components/todos/use-note-list-tasks'
import { EmptyState, IconButton, Screen } from '@/components/ui'
import { useLocalQuery } from '@/state/hooks'

export default function ListTodos() {
  const { listId } = useLocalSearchParams<{ listId: string }>()
  const list = useLocalQuery('GetListDetails', { listId })
  const workspace = useLocalQuery(
    'GetWorkspaceDetails',
    list?.workspaceId ? { workspaceId: list.workspaceId } : 'skip',
  )
  const filters$ = useTodoFilters()
  const { args, status } = useFilterArgs(filters$)
  const scoped = { ...args, listId }
  const overdue = useLocalQuery('GetOverDueTodos', scoped)
  const pending = useLocalQuery('GetPendingTodos', scoped)
  const completed = useLocalQuery('GetCompletedTodos', scoped)
  const notes = useNoteListTasks(listId)

  if (!list)
    return (
      <Screen title="Not found" back>
        <EmptyState
          icon={ListX}
          title="This list is gone"
          body="It is not available in your local workspace."
        />
      </Screen>
    )

  return (
    <Screen
      toolbar={<TodoFilterBar filters$={filters$} />}
      back
      title={list.title}
      subtitle={`${workspace?.title ?? ''}  /  ${pending.length + overdue.length} open`}
      actions={
        <IconButton
          icon={Plus}
          tone="primary"
          label={`Add to ${list.title}`}
          onPress={() =>
            router.push({ pathname: '/todo/edit', params: { listId } })
          }
        />
      }
    >
      <NoteTasksSection
        listId={listId}
        notes={notes}
        {...args}
        status={status}
      />
      <TodoSections
        resetKey={args}
        overdue={overdue}
        pending={pending}
        completed={completed}
        status={status}
        showLocation={false}
        empty="Nothing pending. Add a todo with +."
      />
    </Screen>
  )
}
