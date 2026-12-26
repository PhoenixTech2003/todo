import { Text, TextInput } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import {
  Bell,
  BellOff,
  BellRing,
  CalendarMinus,
  ChevronRight,
  FolderInput,
  Pencil,
  Plus,
  SkipForward,
  FastForward,
  Timer,
  Trash2,
} from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { describeRecurrence } from '@todo/backend/convex/todos/recurrence'
import { describeSilence, isSilenced } from '@todo/backend/convex/todos/silence'
import {
  describeReminders,
  remindersOf,
} from '@todo/backend/convex/notifications/reminderTimes'
import type { ReactNode } from 'react'
import {
  TaskCard,
  PriorityChip,
  TaskChip,
  TodoCheck,
  gutterColor,
} from '@/components/todos/todo-row'
import {
  Button,
  Checkbox,
  Docket,
  DocketHeader,
  IconButton,
  Caption,
  SheetBody,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { gutterTime } from '@/lib/todo-time'
import { priorityColor, useTheme } from '@/lib/theme'
import { descriptionExcerpts$ } from '@/state/description'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useStartFocus } from '@/components/focus/use-focus'
import { useQuery } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { hoursAndMinutes } from '@todo/backend/convex/pomodoro/timer'
import { showDialog, showToast } from '@/state/ui'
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
  const skipTodo = useLocalMutation('skipTodoOccurrence')
  const catchUpTodo = useLocalMutation('catchUpTodo')
  const resumeTodo = useLocalMutation('resumeTodo')
  const draft$ = useObservable('')
  const draft = useValue(draft$)
  const startFocus = useStartFocus()
  const seriesId = todo?.seriesId ?? (todo?.recurrence ? id : undefined)
  const focusTime = useQuery(api.pomodoro.queries.forTask, {
    taskId: id,
    seriesId,
  })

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
  const reminders = remindersOf(todo)
  const done = todo.status === 'completed'
  const silenced = isSilenced(todo)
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
          className="flex-1 text-[28px] font-sans-semibold leading-9 tracking-tight"
          style={{
            color: done ? theme.mutedForeground : theme.foreground,
            textDecorationLine: done ? 'line-through' : 'none',
          }}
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
      <Button
        label={
          focusTime?.seriesMinutes
            ? `Focus · ${hoursAndMinutes(focusTime.minutes)} so far${seriesId ? `, ${hoursAndMinutes(focusTime.seriesMinutes)} in the series` : ''}`
            : 'Focus on this'
        }
        icon={Timer}
        variant="outline"
        size="sm"
        disabled={todo.status === 'completed'}
        onPress={() => startFocus({ id: todo._id, title: todo.title })}
      />
      {todo.recurrence && todo.status === 'overdue' ? (
        <Button
          label="Catch up to the next due date"
          icon={FastForward}
          size="sm"
          onPress={() =>
            catchUpTodo({ todoId: todo._id })
              .then(() => showToast('Caught up to the next due date'))
              .catch(fail)
          }
        />
      ) : null}
      {silenced ? (
        <View className="gap-3 rounded-[24px] border border-hairline bg-card p-5">
          <View className="flex-row items-center gap-2">
            <BellOff size={16} color={theme.mutedForeground} />
            <Text className="flex-1 text-sm text-foreground">
              {describeSilence(todo.silence)}
            </Text>
          </View>
          <Button
            label="Resume now"
            icon={BellRing}
            size="sm"
            onPress={() =>
              resumeTodo({ todoId: todo._id })
                .then(() => showToast('Resumed'))
                .catch(fail)
            }
          />
        </View>
      ) : null}
      <DescriptionCard todoId={todo._id} legacy={todo.description} />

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
          accessibilityHint="Sets push reminders"
        >
          <Particular label="Remind">
            <View className="flex-row items-center gap-2">
              <Bell
                size={14}
                color={reminders.length ? theme.primary : theme.mutedForeground}
              />
              <Text
                className={cn(
                  'text-sm',
                  reminders.length
                    ? 'text-foreground'
                    : 'text-muted-foreground',
                )}
              >
                {reminders.length
                  ? describeReminders(reminders)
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
          <View className="mb-3 h-1 bg-sunken">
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

      <View className="flex-row gap-2">
        <IconButton
          label="Edit"
          icon={Pencil}
          onPress={() =>
            router.push({ pathname: '/todo/edit', params: { id: todo._id } })
          }
        />
        <IconButton
          label="Move to another list"
          icon={FolderInput}
          onPress={() =>
            router.push({ pathname: '/todo/move', params: { id: todo._id } })
          }
        />
        {todo.recurrence && !done ? (
          <IconButton
            label={silenced ? 'Change silence' : 'Silence for a while'}
            icon={BellOff}
            onPress={() =>
              router.push({
                pathname: '/todo/silence',
                params: { id: todo._id },
              })
            }
          />
        ) : null}
        {todo.recurrence && !done && !silenced ? (
          <IconButton
            label="Skip today"
            icon={SkipForward}
            onPress={() =>
              skipTodo({ todoId: todo._id })
                .then(() => showToast('Skipped for today'))
                .catch(fail)
            }
          />
        ) : null}
        {todo.dueDate ? (
          <IconButton
            label="Remove from the calendar"
            icon={CalendarMinus}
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
          showDialog(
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

/**
 * The description's first lines; the editor opens full screen. Until it has
 * been opened on this device, the plain-text description stands in.
 */
function DescriptionCard({
  todoId,
  legacy,
}: {
  todoId: string
  legacy?: string
}) {
  const theme = useTheme()
  const excerpt = useValue(descriptionExcerpts$[todoId]) ?? legacy ?? ''
  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: '/todo/description', params: { id: todoId } })
      }
      accessibilityRole="button"
      accessibilityLabel={excerpt ? 'Edit the description' : 'Add a description'}
      className="flex-row items-center gap-3 rounded-[24px] border border-hairline bg-card px-5 py-4 active:opacity-70"
    >
      <View className="flex-1 gap-1">
        <Caption className="uppercase tracking-widest">Description</Caption>
        <Text
          numberOfLines={4}
          className={cn(
            'text-[15px] leading-6',
            excerpt ? 'text-foreground' : 'text-muted-foreground',
          )}
        >
          {excerpt || 'Add a description'}
        </Text>
      </View>
      <ChevronRight size={18} color={theme.mutedForeground} />
    </Pressable>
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
  const priority = subtask.priority ?? 'none'
  const reminders = remindersOf(subtask)
  const showReminders = reminders.length > 0 && !subtask.completed
  return (
    <TaskCard
      check={
        <Checkbox
          checked={subtask.completed}
          color={
            priority !== 'none' ? priorityColor(theme, priority) : undefined
          }
          onChange={onToggle}
          label={`Mark ${subtask.title} ${subtask.completed ? 'incomplete' : 'complete'}`}
        />
      }
      title={subtask.title}
      done={subtask.completed}
      due={{ date: subtask.dueDate, time: subtask.dueTime }}
      onPress={() =>
        router.push({
          pathname: '/subtask',
          params: { todoId: subtask.todoId, id: subtask._id },
        })
      }
      accessibilityHint="Opens the subtask"
      meta={
        priority !== 'none' || showReminders ? (
          <>
            {priority !== 'none' && (
              <PriorityChip
                priority={priority}
                accent={
                  subtask.completed
                    ? theme.mutedForeground
                    : priorityColor(theme, priority)
                }
              />
            )}
            {showReminders && (
              <TaskChip
                icon={Bell}
                label={describeReminders(reminders)}
                color={theme.primary}
              />
            )}
          </>
        ) : undefined
      }
    />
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
