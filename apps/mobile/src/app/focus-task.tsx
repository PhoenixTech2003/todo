import { Text } from '@/components/typography'
import { useObservable, useValue } from '@legendapp/state/react'
import { useMutation } from 'convex/react'
import { router } from 'expo-router'
import { Check, Plus } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { api } from '@todo/backend/convex/_generated/api'
import { useFocus, useFocusTasks } from '@/components/focus/use-focus'
import { TodoRow } from '@/components/todos/todo-row'
import { Caption, SearchBar, SheetBody } from '@/components/ui'
import { priorityColor, useTheme } from '@/lib/theme'
import { focusTask$ } from '@/state/focus'
import { useLocalQuery } from '@/state/hooks'
import { showDialog } from '@/state/ui'
import type { TimerTask } from '@todo/backend/convex/pomodoro/timer'

/** Every open task and subtask by list, to choose what the time counts towards. */
export default function FocusTask() {
  const theme = useTheme()
  // Landscape puts the cut-out or navigation bar at the side.
  const insets = useSafeAreaInsets()
  const side = { marginLeft: insets.left, marginRight: insets.right }
  const { timer, deep, today } = useFocus()
  const assign = useMutation(api.pomodoro.mutations.assign)
  const search$ = useObservable('')
  const searchTerm = useValue(search$)
  const { todos: matched, subtasks } = useFocusTasks(searchTerm)
  const allTodos = useLocalQuery('GetOpenTodos', {})
  // A todo that matches shows all its subtasks; a subtask that matches
  // brings its todo along.
  const term = searchTerm.trim().toLocaleLowerCase()
  const shown = new Set<string>(matched.map((todo) => todo._id))
  const parts = subtasks.filter(
    (part) =>
      shown.has(part.todoId) ||
      (!!term && part.title.toLocaleLowerCase().includes(term)),
  )
  const withParts = new Set([...shown, ...parts.map((part) => part.todoId)])
  const todos = allTodos.filter((todo) => withParts.has(todo._id))
  const partsOf = new Map<string, typeof parts>()
  for (const part of parts)
    partsOf.set(part.todoId, [...(partsOf.get(part.todoId) ?? []), part])
  const chosen = useValue(focusTask$)
  const idle = !timer || timer.status === 'idle'
  const current = idle ? chosen : timer.task

  const apply = (task?: TimerTask, planDate?: string) => {
    if (idle) focusTask$.set(task && { ...task, planDate })
    // A running block goes wholly to the task it ends on.
    else void assign({ task, planDate })
    router.back()
  }
  const pick = (task: TimerTask) => {
    // Only the day's first-3-hours task asks anything.
    if (deep?.taskId !== task.id) return apply(task)
    showDialog(
      'Track this against your first 3 hours?',
      deep.left
        ? `You've done ${deep.done} of ${deep.target} pomodoros, with ${deep.left} left.`
        : `You've already reached all ${deep.target} pomodoros.`,
      [
        { text: 'Just this task', onPress: () => apply(task) },
        { text: 'Track it', onPress: () => apply(task, today) },
      ],
    )
  }

  const groups = new Map<string, Array<(typeof todos)[number]>>()
  for (const todo of todos) {
    const { listTitle, workspaceTitle } = todo.location ?? {}
    const name = listTitle ? `${workspaceTitle} › ${listTitle}` : 'Inbox'
    groups.set(name, [...(groups.get(name) ?? []), todo])
  }
  const sections = [...groups].sort(
    ([a], [b]) =>
      Number(b === 'Inbox') - Number(a === 'Inbox') || a.localeCompare(b),
  )

  return (
    <SheetBody stickyHeaderIndices={[0]}>
      <View
        className="flex-row items-center gap-2 py-2"
        style={{ backgroundColor: theme.card, ...side }}
      >
        <View className="min-w-0 flex-1">
          <SearchBar value$={search$} placeholder="Search your tasks" />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add a task"
          onPress={() => router.push('/todo/edit')}
          className="size-[52px] items-center justify-center rounded-2xl bg-primary active:opacity-80"
        >
          <Plus size={20} color={theme.primaryForeground} />
        </Pressable>
      </View>
      {current && (
        <View style={side}>
          <Row title="No task" onPress={() => apply(undefined)} muted />
        </View>
      )}
      {sections.map(([name, rows]) => (
        <View key={name} style={side}>
          <Caption className="pb-1 pt-3 uppercase tracking-widest">
            {name}
          </Caption>
          {rows.map((todo) => (
            <View key={todo._id}>
              <TodoRow
                todo={todo}
                showLocation={false}
                accessibilityHint="Focuses on this task"
                onPress={() => pick({ id: todo._id, title: todo.title })}
                trailing={
                  current?.id === todo._id ? (
                    <Check
                      size={16}
                      color={theme.primary}
                      accessibilityLabel="Selected"
                    />
                  ) : undefined
                }
              />
              {partsOf.get(todo._id)?.map((part) => (
                <View
                  key={part._id}
                  className="ml-4 border-l border-hairline pl-3"
                >
                  <Row
                    title={part.title}
                    subtitle="Subtask"
                    accent={
                      part.priority && part.priority !== 'none'
                        ? priorityColor(theme, part.priority)
                        : undefined
                    }
                    selected={current?.id === part._id}
                    onPress={() => pick({ id: part._id, title: part.title })}
                  />
                </View>
              ))}
            </View>
          ))}
        </View>
      ))}
      {!todos.length && (
        <Text className="py-6 text-center text-[14px] text-muted-foreground">
          {searchTerm ? 'No open task matches.' : 'No open tasks yet.'}
        </Text>
      )}
    </SheetBody>
  )
}

function Row({
  title,
  subtitle,
  accent,
  selected,
  muted,
  onPress,
}: {
  title: string
  subtitle?: string
  /** The priority's colour, as a todo row's spine shows it. */
  accent?: string
  selected?: boolean
  muted?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      className="min-h-12 flex-row items-center gap-3 border-b border-hairline py-3 active:bg-muted"
    >
      {accent && (
        <View
          className="w-[3px] self-stretch rounded-full"
          style={{ backgroundColor: accent }}
        />
      )}
      <View className="min-w-0 flex-1">
        <Text
          numberOfLines={2}
          className="text-[15px]"
          style={{ color: muted ? theme.mutedForeground : theme.foreground }}
        >
          {title}
        </Text>
        {subtitle && (
          <Text className="text-[12px] text-muted-foreground">{subtitle}</Text>
        )}
      </View>
      {selected && <Check size={16} color={theme.primary} />}
    </Pressable>
  )
}
