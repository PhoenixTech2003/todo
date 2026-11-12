import { Text } from '@/components/typography'
import { addDays, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { router } from 'expo-router'
import { CalendarDays, CornerDownRight, NotebookPen } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { isPastDue } from '@todo/backend/convex/todos/due'
import { Month } from './calendar-dialog'
import { useNoteCalendar } from './use-note-calendar'
import type { Href } from 'expo-router'
import { Caption, Checkbox } from '@/components/ui'
import { dateKey } from '@/lib/calendar-month'
import { cn } from '@/lib/cn'
import { priorityColor, useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'

type Priority = 'high' | 'medium' | 'low' | 'none'

/** One row of a day, whatever it stands for. */
type AgendaEntry = {
  key: string
  title: string
  time: string
  priority: Priority
  /** Where it lives: `Workspace / List`, `Inbox`, or `Notes · Note`. */
  source: string
  fromNotes: boolean
  /** A subtask's task. */
  parent?: string
  progress?: { done: number; total: number }
  done: boolean
  overdue: boolean
  href: Href
  move: (dueDate: string) => Promise<unknown>
  toggle: () => Promise<unknown>
}

type MonthProps = Omit<
  React.ComponentProps<typeof Month>,
  'marked' | 'onMonthChange' | 'onHoldDay' | 'peeking' | 'children'
>

/**
 * The due-date month with what is already planned: days with todos,
 * subtasks or Notes tasks carry a dot, holding one opens its tasks under the
 * month, and each can be ticked off, opened, pushed a day or a week, or moved
 * by tapping another day.
 */
export function AgendaMonth(props: MonthProps) {
  const theme = useTheme()
  const [month, setMonth] = useState(() => parseISO(props.value))
  const [peeking, setPeeking] = useState<string>()
  const [moving, setMoving] = useState<AgendaEntry>()

  // The grid shows days of the months either side.
  const from = dateKey(addDays(startOfMonth(month), -7))
  const to = dateKey(addDays(endOfMonth(month), 14))
  const { todos } = useLocalQuery('getTodosForDateRange', {
    startDate: from,
    endDate: to,
  })
  const subTasks = useLocalQuery('getSubTasksForDateRange', {
    startDate: from,
    endDate: to,
  })
  const notes = useNoteCalendar(from, to)
  const moveTodo = useLocalMutation('moveTodoToDate')
  const moveSubTask = useLocalMutation('moveSubTaskToDate')
  const toggleTodo = useLocalMutation('toggleTodoStatus')
  const toggleSubTask = useLocalMutation('toggleSubTask')

  const placeOf = (location?: {
    listTitle: string | null
    workspaceTitle: string | null
  }) =>
    location?.listTitle
      ? `${location.workspaceTitle} / ${location.listTitle}`
      : 'Inbox'

  const byDate = new Map<string, Array<AgendaEntry>>()
  const add = (date: string, entry: AgendaEntry) =>
    byDate.set(date, [...(byDate.get(date) ?? []), entry])
  for (const todo of todos) {
    if (!todo.dueDate) continue
    const done = todo.status === 'completed'
    add(todo.dueDate, {
      key: todo._id,
      title: todo.title,
      time: todo.dueTime ?? '',
      priority: todo.priority,
      source: placeOf(todo.location),
      fromNotes: false,
      progress: todo.subTasks.total
        ? { done: todo.subTasks.done, total: todo.subTasks.total }
        : undefined,
      done,
      overdue: todo.status === 'overdue',
      href: { pathname: '/todo/[id]', params: { id: todo._id } },
      move: (dueDate) => moveTodo({ todoId: todo._id, dueDate }),
      toggle: () =>
        toggleTodo({
          todoId: todo._id,
          status: !done
            ? 'completed'
            : isPastDue({
                  dueDate: todo.dueDate,
                  dueTime: todo.dueTime,
                  timeZone: todo.timeZone ?? undefined,
                })
              ? 'overdue'
              : 'pending',
        }),
    })
  }
  for (const sub of subTasks) {
    if (!sub.dueDate) continue
    add(sub.dueDate, {
      key: sub._id,
      title: sub.title,
      time: sub.dueTime ?? '',
      priority: sub.priority ?? 'none',
      source: placeOf(sub.parent.location),
      fromNotes: false,
      parent: sub.parent.title,
      done: sub.completed,
      overdue: false,
      href: { pathname: '/todo/[id]', params: { id: sub.todoId } },
      move: (dueDate) => moveSubTask({ subTaskId: sub._id, dueDate }),
      toggle: () =>
        toggleSubTask({ subTaskId: sub._id, completed: !sub.completed }),
    })
  }
  for (const task of notes.tasks)
    add(task.dueDate, {
      key: `${task.noteId}:${task.entryId}`,
      title: task.title,
      time: task.dueTime,
      priority: task.priority,
      source: `Notes · ${task.noteTitle || 'Untitled note'}`,
      fromNotes: true,
      parent: task.parentEntryId ? task.parentTitle || 'A task' : undefined,
      done: false,
      overdue: false,
      // A Notes subtask opens on its task's page.
      href: {
        pathname: '/note-task',
        params: {
          noteId: task.noteId,
          entryId: task.parentEntryId ?? task.entryId,
        },
      },
      move: (dueDate) => notes.moveToDate(task, dueDate),
      toggle: () => notes.complete(task),
    })
  // Timed ones in order, then the day's untimed ones; a task before its parts.
  for (const entries of byDate.values())
    entries.sort(
      (a, b) =>
        (a.time || '99:99').localeCompare(b.time || '99:99') ||
        Number(!!a.parent) - Number(!!b.parent),
    )

  const run = (action: Promise<unknown>, success: string) =>
    action
      .then(() => showToast(success))
      .catch((error: Error) => showToast(error.message, 'error'))
  const move = (entry: AgendaEntry, dueDate: string) =>
    run(
      entry.move(dueDate),
      `“${entry.title}” moved to ${format(parseISO(dueDate), 'EEE d MMM')}`,
    )

  const entries = peeking ? (byDate.get(peeking) ?? []) : []

  return (
    <Month
      {...props}
      marked={new Set(byDate.keys())}
      onMonthChange={setMonth}
      peeking={peeking}
      onHoldDay={(key) => {
        setMoving(undefined)
        setPeeking(key === peeking ? undefined : key)
      }}
      // While moving, a tap is where the task goes, not the new due date.
      onPick={(key) => {
        if (!moving) return props.onPick(key)
        void move(moving, key)
        setMoving(undefined)
        setPeeking(key)
      }}
    >
      {moving ? (
        <View className="mx-3 mt-2 flex-row items-center gap-3 rounded-2xl bg-primary/10 px-4 py-3">
          <CalendarDays size={16} color={theme.primary} />
          <Text className="flex-1 text-[13px] text-foreground">
            Tap a day to move “{moving.title}”
          </Text>
          <Pressable hitSlop={8} onPress={() => setMoving(undefined)}>
            <Text className="text-[13px] font-sans-semibold text-primary">
              Cancel
            </Text>
          </Pressable>
        </View>
      ) : peeking ? (
        <View className="mx-3 mt-2 overflow-hidden rounded-2xl border border-hairline">
          <View className="flex-row items-center justify-between bg-muted px-4 py-2">
            <Text className="text-[13px] font-sans-semibold text-foreground">
              {format(parseISO(peeking), 'EEEE d MMM')}
            </Text>
            <Caption>
              {entries.length
                ? `${entries.length} ${entries.length === 1 ? 'task' : 'tasks'}`
                : 'Nothing due'}
            </Caption>
          </View>
          <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled>
            {entries.map((entry, index) => (
              <AgendaRow
                key={entry.key}
                entry={entry}
                first={index === 0}
                shift={(days) =>
                  move(entry, dateKey(addDays(parseISO(peeking), days)))
                }
                onMove={() => setMoving(entry)}
                onToggle={() =>
                  run(
                    entry.toggle(),
                    `“${entry.title}” ${entry.done ? 'is open again' : 'is done'}`,
                  )
                }
                onOpen={() => {
                  // The calendar closes first, so the page opens on top.
                  props.onClose()
                  router.push(entry.href)
                }}
              />
            ))}
          </ScrollView>
        </View>
      ) : (
        <Caption className="px-5 pt-2 text-center">
          Hold a day to see what is due on it
        </Caption>
      )}
    </Month>
  )
}

function AgendaRow({
  entry,
  first,
  shift,
  onMove,
  onToggle,
  onOpen,
}: {
  entry: AgendaEntry
  first: boolean
  shift: (days: number) => void
  onMove: () => void
  onToggle: () => void
  onOpen: () => void
}) {
  const theme = useTheme()
  const ink =
    entry.priority === 'none' ? undefined : priorityColor(theme, entry.priority)
  const details = [
    entry.source,
    entry.priority !== 'none' &&
      `${entry.priority[0].toUpperCase()}${entry.priority.slice(1)} priority`,
    entry.progress && `${entry.progress.done}/${entry.progress.total} subtasks`,
    entry.done && 'Done',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <View
      className={cn(
        'flex-row gap-3 py-3 pr-4',
        entry.parent ? 'pl-8' : 'pl-4',
        !first && 'border-t border-hairline',
      )}
    >
      <View
        className="w-1 self-stretch rounded-full"
        style={{ backgroundColor: ink ?? theme.hairline }}
      />
      <Checkbox
        checked={entry.done}
        color={ink}
        label={`Mark ${entry.title} ${entry.done ? 'not done' : 'done'}`}
        onChange={onToggle}
      />
      <View className="min-w-0 flex-1 gap-1">
        <Pressable
          accessibilityRole="link"
          accessibilityHint="Opens it"
          onPress={onOpen}
          className="flex-row items-start gap-2 active:opacity-70"
        >
          <Text
            className={cn(
              'flex-1 text-[14px] font-sans-medium',
              entry.done
                ? 'text-muted-foreground line-through'
                : 'text-foreground',
            )}
          >
            {entry.title}
          </Text>
          <Text
            className="text-[12px] font-sans-medium"
            style={{
              color: entry.overdue ? theme.destructive : theme.mutedForeground,
            }}
          >
            {entry.time || 'All day'}
          </Text>
        </Pressable>
        {entry.parent ? (
          <View className="flex-row items-center gap-1.5">
            <CornerDownRight size={12} color={theme.mutedForeground} />
            <Caption numberOfLines={1} className="flex-1">
              {entry.parent}
            </Caption>
          </View>
        ) : null}
        <View className="flex-row items-center gap-1.5">
          {entry.fromNotes ? (
            <NotebookPen size={12} color={theme.mutedForeground} />
          ) : null}
          <Caption numberOfLines={1} className="flex-1">
            {entry.overdue ? `Overdue · ${details}` : details}
          </Caption>
        </View>
        {!entry.done && (
          <View className="flex-row flex-wrap gap-2 pt-1">
            <Chip label="+1 day" onPress={() => shift(1)} />
            <Chip label="+1 week" onPress={() => shift(7)} />
            <Chip label="Move…" onPress={onMove} />
          </View>
        )}
      </View>
    </View>
  )
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={4}
      className="min-h-8 justify-center rounded-lg border border-control-border px-3 active:bg-muted"
    >
      <Text className="text-[12px] font-sans-medium text-foreground">
        {label}
      </Text>
    </Pressable>
  )
}
