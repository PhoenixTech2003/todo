import { Text } from '@/components/typography'
import { addDays, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { CalendarDays, NotebookPen } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import { Month } from './calendar-dialog'
import { useNoteCalendar } from './use-note-calendar'
import type { NoteTask } from './use-note-calendar'
import type { Todo } from '@/types/global'
import { Caption } from '@/components/ui'
import { dateKey } from '@/lib/calendar-month'
import { cn } from '@/lib/cn'
import { priorityColor, useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'

type AgendaItem =
  | { kind: 'todo'; key: string; todo: Todo; time: string }
  | { kind: 'note'; key: string; task: NoteTask; time: string }

type MonthProps = Omit<
  React.ComponentProps<typeof Month>,
  'marked' | 'onMonthChange' | 'onHoldDay' | 'peeking' | 'children'
>

/**
 * The due-date month with what is already planned: days with todos or Notes
 * tasks carry a dot, holding one opens its tasks under the month, and each
 * can be pushed a day or a week, or moved by tapping another day.
 */
export function AgendaMonth(props: MonthProps) {
  const theme = useTheme()
  const [month, setMonth] = useState(() => parseISO(props.value))
  const [peeking, setPeeking] = useState<string>()
  const [moving, setMoving] = useState<AgendaItem>()

  // The grid shows days of the months either side.
  const from = dateKey(addDays(startOfMonth(month), -7))
  const to = dateKey(addDays(endOfMonth(month), 14))
  const { todos } = useLocalQuery('getTodosForDateRange', {
    startDate: from,
    endDate: to,
  })
  const notes = useNoteCalendar(from, to)
  const moveTodo = useLocalMutation('moveTodoToDate')

  const byDate = new Map<string, Array<AgendaItem>>()
  const add = (date: string, item: AgendaItem) =>
    byDate.set(date, [...(byDate.get(date) ?? []), item])
  for (const todo of todos)
    if (todo.dueDate)
      add(todo.dueDate, {
        kind: 'todo',
        key: todo._id,
        todo,
        time: todo.dueTime ?? '',
      })
  for (const task of notes.tasks)
    add(task.dueDate, {
      kind: 'note',
      key: `${task.noteId}:${task.entryId}`,
      task,
      time: task.dueTime,
    })
  for (const items of byDate.values())
    items.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'))

  const move = (item: AgendaItem, dueDate: string) => {
    const title = item.kind === 'todo' ? item.todo.title : item.task.title
    const done: Promise<unknown> =
      item.kind === 'todo'
        ? moveTodo({ todoId: item.todo._id, dueDate })
        : notes.moveToDate(item.task, dueDate)
    done
      .then(() =>
        showToast(
          `“${title}” moved to ${format(parseISO(dueDate), 'EEE d MMM')}`,
        ),
      )
      .catch((error: Error) => showToast(error.message, 'error'))
  }

  const items = peeking ? (byDate.get(peeking) ?? []) : []
  const movingTitle =
    moving?.kind === 'todo' ? moving.todo.title : moving?.task.title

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
        move(moving, key)
        setMoving(undefined)
        setPeeking(key)
      }}
    >
      {moving ? (
        <View className="mx-3 mt-2 flex-row items-center gap-3 rounded-2xl bg-primary/10 px-4 py-3">
          <CalendarDays size={16} color={theme.primary} />
          <Text className="flex-1 text-[13px] text-foreground">
            Tap a day to move “{movingTitle}”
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
              {items.length
                ? `${items.length} ${items.length === 1 ? 'task' : 'tasks'}`
                : 'Nothing due'}
            </Caption>
          </View>
          <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled>
            {items.map((item, index) => (
              <AgendaRow
                key={item.key}
                item={item}
                first={index === 0}
                shift={(days) =>
                  move(item, dateKey(addDays(parseISO(peeking), days)))
                }
                onMove={() => setMoving(item)}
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
  item,
  first,
  shift,
  onMove,
}: {
  item: AgendaItem
  first: boolean
  shift: (days: number) => void
  onMove: () => void
}) {
  const theme = useTheme()
  const todo = item.kind === 'todo' ? item.todo : undefined
  const title = todo ? todo.title : item.kind === 'note' ? item.task.title : ''
  const priority =
    (todo
      ? todo.priority
      : item.kind === 'note'
        ? item.task.priority
        : undefined) ?? 'none'
  const done = todo?.status === 'completed'
  const overdue = todo?.status === 'overdue'
  const source = todo
    ? todo.location?.listTitle
      ? `${todo.location.workspaceTitle} / ${todo.location.listTitle}`
      : 'Inbox'
    : item.kind === 'note'
      ? `Notes · ${item.task.noteTitle || 'Untitled note'}`
      : ''
  const details = [
    source,
    priority !== 'none' &&
      `${priority[0].toUpperCase()}${priority.slice(1)} priority`,
    todo &&
      todo.subTasks.total > 0 &&
      `${todo.subTasks.done}/${todo.subTasks.total} subtasks`,
    done && 'Done',
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <View
      className={cn(
        'flex-row gap-3 px-4 py-3',
        !first && 'border-t border-hairline',
      )}
    >
      <View
        className="w-1 self-stretch rounded-full"
        style={{
          backgroundColor:
            priority === 'none'
              ? theme.hairline
              : priorityColor(theme, priority),
        }}
      />
      <View className="min-w-0 flex-1 gap-1">
        <View className="flex-row items-start gap-2">
          <Text
            className={cn(
              'flex-1 text-[14px] font-sans-medium',
              done ? 'text-muted-foreground line-through' : 'text-foreground',
            )}
          >
            {title}
          </Text>
          <Text
            className="text-[12px] font-sans-medium"
            style={{
              color: overdue ? theme.destructive : theme.mutedForeground,
            }}
          >
            {item.time || 'All day'}
          </Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          {item.kind === 'note' ? (
            <NotebookPen size={12} color={theme.mutedForeground} />
          ) : null}
          <Caption numberOfLines={1} className="flex-1">
            {overdue ? `Overdue · ${details}` : details}
          </Caption>
        </View>
        <View className="flex-row flex-wrap gap-2 pt-1">
          <Chip label="+1 day" onPress={() => shift(1)} />
          <Chip label="+1 week" onPress={() => shift(7)} />
          <Chip label="Move…" onPress={onMove} />
        </View>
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
