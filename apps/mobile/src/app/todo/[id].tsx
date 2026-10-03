import { Text, TextInput } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import {
  Bell,
  CalendarMinus,
  FolderInput,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react-native'
import { Alert, Pressable, View } from 'react-native'
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from 'react-native-reanimated'
import { useObservable, useValue } from '@legendapp/state/react'
import { describeRecurrence } from '../../../convex/todos/recurrence'
import { describeTodoReminder } from '../../../convex/notifications/reminderTimes'
import type { ReactNode } from 'react'
import { TodoCheck, gutterColor } from '@/components/todos/todo-row'
import {
  Button,
  Checkbox,
  Docket,
  DocketHeader,
  Caption,
  SheetBody,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { gutterTime } from '@/lib/todo-time'
import { priorityColor, useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'
import type { SubTask } from '@/types/global'

function Particular({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <View className="flex-row items-baseline gap-3 border-b border-hairline py-4">
      <Caption className="w-20 uppercase tracking-widest">{label}</Caption>
      <View className="flex-1">{children}</View>
    </View>
  )
}

export default function TodoDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const theme = useTheme()
  const todo = useLocalQuery('getTodo', { todoId: id })
  const { subtasks, progress } = useLocalQuery('GetAllSubtasks', { todoId: id })
  const addSubTask = useLocalMutation('addSubTask')
  const toggleSubTask = useLocalMutation('toggleSubTask')
  const removeDate = useLocalMutation('removeTodoFromDate')
  const deleteTodo = useLocalMutation('deleteTodo')
  const draft$ = useObservable('')
  const draft = useValue(draft$)

  if (!todo)
    return (
      <SheetBody>
        <Text className="text-lg font-sans-semibold text-foreground">
          This todo is gone
        </Text>
        <Text className="text-sm text-muted-foreground">
          It may have been deleted on another device.
        </Text>
      </SheetBody>
    )

  const due = gutterTime(todo.dueDate, todo.dueTime, todo.status)
  const done = todo.status === 'completed'
  const fail = (error: Error) => showToast(error.message, 'error')

  const quickAdd = () => {
    const title = draft$.peek().trim()
    if (!title) return
    draft$.set('')
    addSubTask({ todoId: todo._id, title }).catch(fail)
  }

  return (
    <SheetBody>
      <View className="flex-row items-start gap-3">
        <View className="pt-1">
          <TodoCheck todo={todo} size={26} />
        </View>
        <Text
          className={cn(
            'flex-1 text-[28px] font-sans-semibold leading-9 tracking-tight text-foreground',
            done && 'text-muted-foreground line-through',
          )}
        >
          {todo.title}
        </Text>
        <Text
          className="pt-1.5 font-sans-semibold text-sm"
          style={{
            color: done ? theme.mutedForeground : gutterColor(theme, due.tone),
          }}
        >
          {due.short}
        </Text>
      </View>
      {todo.description ? (
        <Text className="text-[15px] leading-6 text-muted-foreground">
          {todo.description}
        </Text>
      ) : null}

      <View className="rounded-[24px] border border-hairline bg-card px-5">
        <Particular label="Due">
          <Text
            className={cn(
              'text-sm',
              todo.dueDate ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {todo.dueDate ? due.long : 'No due date'}
          </Text>
        </Particular>
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/reminder',
              params: { kind: 'todo', id: todo._id },
            })
          }
          accessibilityHint="Sets a push reminder"
        >
          <Particular label="Remind">
            <View className="flex-row items-center gap-2">
              <Bell
                size={14}
                color={todo.reminderAt ? theme.primary : theme.mutedForeground}
              />
              <Text
                className={cn(
                  'text-sm',
                  todo.reminderAt ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {todo.reminderAt
                  ? describeTodoReminder(todo.reminderAt)
                  : 'Add a reminder'}
              </Text>
            </View>
          </Particular>
        </Pressable>
        <Particular label="Repeats">
          <Text className="text-sm text-foreground">
            {todo.recurrence ? describeRecurrence(todo.recurrence) : 'Never'}
          </Text>
        </Particular>
        <Particular label="Priority">
          <View className="flex-row items-center gap-2">
            <View
              className="h-3 w-[3px] rounded-full"
              style={{ backgroundColor: priorityColor(theme, todo.priority) }}
            />
            <Text className="text-sm capitalize text-foreground">
              {todo.priority === 'none' ? 'Unset' : todo.priority}
            </Text>
          </View>
        </Particular>
        <Particular label="Status">
          <Text className="text-sm capitalize text-foreground">
            {todo.status}
          </Text>
        </Particular>
        <Particular label="List">
          <Text className="text-sm text-foreground">
            {todo.location?.listId
              ? `${todo.location.workspaceTitle} / ${todo.location.listTitle}`
              : 'Inbox'}
          </Text>
        </Particular>
      </View>

      <Docket>
        <DocketHeader
          label="Subtasks"
          count={progress.total ? progress.done : undefined}
          action={
            <Pressable
              hitSlop={10}
              className="ml-2"
              accessibilityLabel="Add a subtask with details"
              onPress={() =>
                router.push({
                  pathname: '/subtask',
                  params: { todoId: todo._id },
                })
              }
            >
              <Plus size={18} color={theme.primary} />
            </Pressable>
          }
        />
        {progress.total > 0 && (
          <View className="h-1 bg-sunken">
            <View
              className="h-full bg-primary"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
          </View>
        )}
        {subtasks.map((subtask) => (
          <SubtaskRow
            key={subtask._id}
            subtask={subtask}
            onToggle={(completed) => {
              const finishes = completed && progress.remaining === 1
              toggleSubTask({ subTaskId: subtask._id, completed })
                .then(
                  () =>
                    finishes &&
                    showToast('Every subtask is done — todo complete'),
                )
                .catch(fail)
            }}
          />
        ))}
        <View className="flex-row items-center gap-2 px-4 py-2">
          <Plus size={16} color={theme.mutedForeground} />
          <InlineInput
            value={draft}
            onChange={(text) => draft$.set(text)}
            onSubmit={quickAdd}
          />
          {/* A reminder needs the full form; carry over what was typed. */}
          <Pressable
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Add a subtask with a reminder"
            onPress={() => {
              const title = draft$.peek().trim()
              draft$.set('')
              router.push({
                pathname: '/subtask',
                params: { todoId: todo._id, ...(title && { title }) },
              })
            }}
            className="size-11 items-center justify-center rounded-full active:bg-muted"
          >
            <Bell size={17} color={theme.mutedForeground} />
          </Pressable>
        </View>
      </Docket>

      <View className="flex-row flex-wrap gap-2">
        <Button
          label="Edit"
          icon={Pencil}
          variant="outline"
          size="sm"
          className="flex-1"
          onPress={() =>
            router.push({ pathname: '/todo/edit', params: { id: todo._id } })
          }
        />
        <Button
          label="Move"
          icon={FolderInput}
          variant="outline"
          size="sm"
          className="flex-1"
          onPress={() =>
            router.push({ pathname: '/todo/move', params: { id: todo._id } })
          }
        />
        {todo.dueDate ? (
          <Button
            label="Undate"
            icon={CalendarMinus}
            variant="outline"
            size="sm"
            className="flex-1"
            onPress={() =>
              removeDate({ todoId: todo._id })
                .then(() => showToast('Removed from the calendar'))
                .catch(fail)
            }
          />
        ) : null}
      </View>
      <Button
        label="Delete todo"
        icon={Trash2}
        variant="destructive"
        onPress={() =>
          Alert.alert(
            `Delete “${todo.title}”?`,
            'Its subtasks are deleted too.',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () =>
                  deleteTodo({ todoId: todo._id })
                    .then(() => {
                      router.back()
                      showToast('Todo deleted')
                    })
                    .catch(fail),
              },
            ],
          )
        }
      />
    </SheetBody>
  )
}

function SubtaskRow({
  subtask,
  onToggle,
}: {
  subtask: SubTask
  onToggle: (completed: boolean) => void
}) {
  const theme = useTheme()
  const due = gutterTime(subtask.dueDate, subtask.dueTime)
  return (
    <Animated.View
      entering={FadeIn}
      exiting={FadeOut}
      layout={LinearTransition.duration(200)}
    >
      <Pressable
        onPress={() =>
          router.push({
            pathname: '/subtask',
            params: { todoId: subtask.todoId, id: subtask._id },
          })
        }
        className="flex-row items-start gap-3 border-t border-hairline px-5 py-4 active:bg-muted/60"
      >
        <Checkbox
          size={20}
          checked={subtask.completed}
          onChange={onToggle}
          label={`Mark ${subtask.title} ${subtask.completed ? 'incomplete' : 'complete'}`}
        />
        <View className="flex-1 gap-0.5">
          <Text
            className={cn(
              'text-[15px] text-foreground',
              subtask.completed && 'text-muted-foreground line-through',
            )}
          >
            {subtask.title}
          </Text>
          {subtask.description ? (
            <Text
              numberOfLines={1}
              className="text-[13px] text-muted-foreground"
            >
              {subtask.description}
            </Text>
          ) : null}
          {subtask.reminderAt && !subtask.completed ? (
            <View className="flex-row items-center gap-1">
              <Bell size={11} color={theme.primary} />
              <Caption className="text-[11px] text-primary">
                {describeTodoReminder(subtask.reminderAt)}
              </Caption>
            </View>
          ) : null}
        </View>
        <Text
          className="font-sans-semibold text-[11px]"
          style={{
            color: subtask.completed
              ? theme.mutedForeground
              : gutterColor(theme, due.tone),
          }}
        >
          {due.short}
        </Text>
      </Pressable>
    </Animated.View>
  )
}

function InlineInput({
  value,
  onChange,
  onSubmit,
}: {
  value: string
  onChange: (text: string) => void
  onSubmit: () => void
}) {
  const theme = useTheme()
  return (
    <View className="flex-1">
      <TextInput
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        placeholder="Break it down — add a subtask"
        placeholderTextColor={theme.mutedForeground}
        selectionColor={theme.primary}
        returnKeyType="done"
        submitBehavior="submit"
        textAlignVertical="center"
        style={{
          minHeight: 44,
          paddingVertical: 0,
          fontSize: 15,
          lineHeight: 20,
          includeFontPadding: false,
          color: theme.foreground,
        }}
      />
    </View>
  )
}
