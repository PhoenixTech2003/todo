import { Text } from '@/components/typography'
import { addDays, format, parseISO } from 'date-fns'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import {
  CalendarDays,
  CalendarMinus,
  Move,
  NotebookPen,
  Plus,
} from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, SectionList, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useValue } from '@legendapp/state/react'
import { TodoRow } from '@/components/todos/todo-row'
import { Button, Caption, PILL_CLEARANCE, Screen } from '@/components/ui'
import { dateKey } from '@/lib/calendar-month'
import { useTheme } from '@/lib/theme'
import { RowsSkeleton, useFirstSync } from '@/components/paging'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import type { Todo } from '@/types/global'
import { useNoteCalendar } from '@/components/calendar/use-note-calendar'
import type { NoteTask } from '@/components/calendar/use-note-calendar'
import { CalendarDialog } from '@/components/calendar/calendar-dialog'
import { errorText } from '@/components/plan/use-plan'
import { showToast } from '@/state/ui'

/** How far ahead of the chosen day the timeline reaches. */
const HORIZON_DAYS = 365

/** A task waiting for its new day, picked in the calendar dialog. */
type Moving = { title: string; move: (dueDate: string) => Promise<unknown> }

type Row =
  | { kind: 'todo'; todo: Todo }
  | { kind: 'note'; task: NoteTask }
  | { kind: 'label'; label: string; count: number }
  | { kind: 'empty' }
type Day = { date: string; count: number; data: Array<Row> }

/** One day of the timeline: its todos, then its Notes tasks, labelled once both are there. */
function rowsFor(todos: Array<Todo>, notes: Array<NoteTask>): Array<Row> {
  const both = todos.length > 0 && notes.length > 0
  return [
    ...(both
      ? [{ kind: 'label', label: 'To-do', count: todos.length } as const]
      : []),
    ...todos.map((todo) => ({ kind: 'todo', todo }) as const),
    ...(notes.length
      ? [{ kind: 'label', label: 'From Notes', count: notes.length } as const]
      : []),
    ...notes.map((task) => ({ kind: 'note', task }) as const),
    ...(todos.length + notes.length === 0 ? [{ kind: 'empty' } as const] : []),
  ]
}

/**
 * The days ahead as one timeline: each date heads its tasks and, scrolled up,
 * stays pinned under the header until the next date takes its place. The
 * calendar button jumps the timeline to any day.
 */
export default function Calendar() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const now = new Date(useValue(useReplica().clock$))
  const today = dateKey(now)
  // The first day on the timeline: today, or the day picked in the calendar.
  const [from, setFrom] = useState(today)
  const to = dateKey(addDays(parseISO(from), HORIZON_DAYS))
  const { todos } = useLocalQuery('getTodosForDateRange', {
    startDate: from,
    endDate: to,
  })
  const notes = useNoteCalendar(from, to)
  const moveTodo = useLocalMutation('moveTodoToDate')
  const loading = useFirstSync()
  const [dialog, setDialog] = useState<
    { kind: 'jump' } | { kind: 'move'; moving: Moving } | null
  >(null)

  const byDay = new Map<string, { todos: Array<Todo>; notes: Array<NoteTask> }>(
    [[from, { todos: [], notes: [] }]],
  )
  const dayOf = (date: string) => {
    const day = byDay.get(date) ?? { todos: [], notes: [] }
    byDay.set(date, day)
    return day
  }
  for (const todo of todos)
    if (todo.dueDate) dayOf(todo.dueDate).todos.push(todo)
  for (const task of notes.tasks) dayOf(task.dueDate).notes.push(task)
  const days: Array<Day> = [...byDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, day]) => ({
      date,
      count: day.todos.length + day.notes.length,
      data: rowsFor(day.todos, day.notes),
    }))

  const startMove = (moving: Moving) => {
    void Haptics.selectionAsync()
    setDialog({ kind: 'move', moving })
  }
  const pick = (date: Date) => {
    const key = dateKey(date)
    const current = dialog
    setDialog(null)
    if (current?.kind === 'jump') return setFrom(key)
    if (current?.kind !== 'move') return
    if (key < today) return showToast('Pick today or a later day.', 'error')
    current.moving
      .move(key)
      .then(() =>
        showToast(
          `“${current.moving.title}” moved to ${format(date, 'd MMMM')}`,
        ),
      )
      .catch((error: unknown) => showToast(errorText(error), 'error'))
  }

  return (
    <Screen
      title="Calendar"
      subtitle="Make space for what’s ahead"
      scroll={false}
      toolbar={
        from !== today && (
          <View className="flex-row items-center justify-between gap-3">
            <Caption className="text-[13px]">
              From {format(parseISO(from), 'EEEE d MMMM')}
            </Caption>
            <Button
              label="Back to today"
              variant="ghost"
              size="sm"
              onPress={() => setFrom(today)}
            />
          </View>
        )
      }
    >
      {loading ? (
        <RowsSkeleton rows={4} />
      ) : (
        <SectionList
          // A new first day starts the timeline from its top.
          key={from}
          sections={days}
          keyExtractor={(row, index) =>
            row.kind === 'todo'
              ? row.todo._id
              : row.kind === 'note'
                ? `${row.task.noteId}:${row.task.entryId}`
                : `${row.kind}-${index}`
          }
          stickySectionHeadersEnabled
          style={{ marginHorizontal: -20 }}
          contentContainerStyle={{
            paddingHorizontal: 8,
            paddingBottom: insets.bottom + PILL_CLEARANCE,
          }}
          renderSectionHeader={({ section }) => (
            <DayHeading
              date={section.date}
              today={today}
              count={section.count}
            />
          )}
          renderItem={({ item }) => {
            if (item.kind === 'label')
              return <SectionLabel label={item.label} count={item.count} />
            if (item.kind === 'empty')
              return (
                <Caption className="px-3 pb-4 text-[13px]">
                  Nothing due. Tap + to plan something.
                </Caption>
              )
            if (item.kind === 'todo') {
              const { todo } = item
              return (
                <TodoRow
                  todo={todo}
                  trailing={
                    todo.status !== 'completed' && (
                      <MoveButton
                        title={todo.title}
                        onPress={() =>
                          startMove({
                            title: todo.title,
                            move: (dueDate) =>
                              moveTodo({ todoId: todo._id, dueDate }),
                          })
                        }
                      />
                    )
                  }
                />
              )
            }
            const { task } = item
            return (
              <NoteTaskRow
                task={task}
                onMove={() =>
                  startMove({
                    title: task.title,
                    move: (dueDate) => notes.moveToDate(task, dueDate),
                  })
                }
                onRemove={() =>
                  notes
                    .removeFromDate(task)
                    .then(() =>
                      showToast(`“${task.title}” removed from the day`),
                    )
                    .catch((error: unknown) =>
                      showToast(errorText(error), 'error'),
                    )
                }
              />
            )
          }}
        />
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go to a date"
        onPress={() => {
          void Haptics.selectionAsync()
          setDialog({ kind: 'jump' })
        }}
        className="absolute right-5 size-14 items-center justify-center rounded-full bg-primary active:opacity-80"
        style={{
          bottom: Math.max(insets.bottom, 12) + 76,
          shadowColor: '#000',
          shadowOpacity: 0.25,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 6,
        }}
      >
        <CalendarDays size={22} color={theme.primaryForeground} />
      </Pressable>

      <CalendarDialog
        open={dialog !== null}
        title={
          dialog?.kind === 'move'
            ? `Move “${dialog.moving.title}” to…`
            : 'Go to a date'
        }
        value={parseISO(from)}
        minimumDate={dialog?.kind === 'move' ? parseISO(today) : undefined}
        onPick={pick}
        onClose={() => setDialog(null)}
      />
    </Screen>
  )
}

/** A date heading the timeline; it pins under the header while its tasks scroll by. */
function DayHeading({
  date,
  today,
  count,
}: {
  date: string
  today: string
  count: number
}) {
  const theme = useTheme()
  const day = parseISO(date)
  const relative =
    date === today
      ? 'Today'
      : date === dateKey(addDays(parseISO(today), 1))
        ? 'Tomorrow'
        : null
  return (
    <View
      accessibilityRole="header"
      className="flex-row items-center gap-3 px-3 pb-3 pt-4"
      style={{ backgroundColor: theme.background }}
    >
      <View className="min-w-0 flex-1">
        <Text className="text-[17px] font-sans-semibold text-foreground">
          {relative ?? format(day, 'EEEE d MMMM')}
        </Text>
        <Caption className="text-[12px]">
          {relative ? format(day, 'EEEE d MMMM') : format(day, 'yyyy')}
          {count > 0 ? ` · ${count} ${count === 1 ? 'task' : 'tasks'}` : ''}
        </Caption>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add a todo on ${format(day, 'EEEE d MMMM')}`}
        onPress={() =>
          router.push({ pathname: '/todo/edit', params: { date } })
        }
        className="size-11 items-center justify-center rounded-2xl bg-primary/10 active:opacity-70"
      >
        <Plus size={18} color={theme.primary} />
      </Pressable>
    </View>
  )
}

/** A heading inside a day: which app these tasks live in. */
function SectionLabel({ label, count }: { label: string; count: number }) {
  return (
    <View className="flex-row items-center justify-between px-3 pb-2 pt-1">
      <Caption className="uppercase tracking-[1.5px]">{label}</Caption>
      <Caption>{count}</Caption>
    </View>
  )
}

function MoveButton({
  title,
  onPress,
}: {
  title: string
  onPress: () => void
}) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Move ${title} to another day`}
      hitSlop={8}
      onPress={onPress}
      className="-mr-2 size-9 items-center justify-center rounded-xl active:opacity-70"
    >
      <Move size={18} color={theme.mutedForeground} />
    </Pressable>
  )
}

/** A brainstorming task still in its note, which can be moved or taken off the day. */
function NoteTaskRow({
  task,
  onMove,
  onRemove,
}: {
  task: NoteTask
  onMove: () => void
  onRemove: () => void
}) {
  const theme = useTheme()
  return (
    <View
      className="mx-3 mb-3 flex-row items-center gap-3 rounded-2xl border px-4 py-3"
      style={{
        backgroundColor: theme.taskBackground,
        borderColor: theme.hairline,
      }}
    >
      <NotebookPen size={18} color={theme.mutedForeground} />
      <View className="min-w-0 flex-1">
        <Text
          numberOfLines={1}
          className="text-[15px] font-sans-medium text-foreground"
        >
          {task.title}
        </Text>
        <Caption numberOfLines={1}>
          {task.dueTime || 'Any time'} · Notes / {task.noteTitle || 'Untitled'}
        </Caption>
      </View>
      <MoveButton title={task.title} onPress={onMove} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${task.title} from this day`}
        hitSlop={8}
        onPress={onRemove}
        className="size-11 items-center justify-center rounded-2xl active:opacity-70"
      >
        <CalendarMinus size={18} color={theme.mutedForeground} />
      </Pressable>
    </View>
  )
}
