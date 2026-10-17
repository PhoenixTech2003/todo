import { Text } from '@/components/typography'
import { addMonths, format, isSameMonth, isToday } from 'date-fns'
import * as Haptics from 'expo-haptics'
import { router } from 'expo-router'
import {
  CalendarMinus,
  ChevronLeft,
  ChevronRight,
  Move,
  NotebookPen,
  Plus,
} from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { TodoRow } from '@/components/todos/todo-row'
import {
  Button,
  Docket,
  DocketEmpty,
  DocketHeader,
  IconButton,
  Caption,
  Screen,
} from '@/components/ui'
import {
  dateKey,
  getMonthGrid,
  monthKey,
  parseCalendarMonth,
} from '@/lib/calendar-month'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import {
  LoadMore,
  RowsSkeleton,
  useFirstSync,
  usePaged,
} from '@/components/paging'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import type { Todo } from '@/types/global'
import { useNoteCalendar } from '@/components/calendar/use-note-calendar'
import type { NoteTask } from '@/components/calendar/use-note-calendar'
import { errorText } from '@/components/plan/use-plan'
import { showToast } from '@/state/ui'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** A task waiting for its new day: the next day tapped receives it. */
type Moving = { title: string; move: (dueDate: string) => Promise<unknown> }

export default function Calendar() {
  const theme = useTheme()
  const now = new Date(useValue(useReplica().clock$))
  const today = dateKey(now)
  const state$ = useObservable({
    month: monthKey(new Date()),
    selected: dateKey(new Date()),
  })
  const month = parseCalendarMonth(useValue(state$.month), new Date())
  const selected = useValue(state$.selected)
  const { weeks, days } = getMonthGrid(month)
  const { todos } = useLocalQuery('getTodosForDateRange', {
    startDate: dateKey(days[0]),
    endDate: dateKey(days[days.length - 1]),
  })

  const byDay = new Map<string, Array<Todo>>()
  for (const todo of todos) {
    const list = byDay.get(todo.dueDate!) ?? []
    list.push(todo)
    byDay.set(todo.dueDate!, list)
  }
  const dayTodos = byDay.get(selected) ?? []
  const notes = useNoteCalendar(
    dateKey(days[0]),
    dateKey(days[days.length - 1]),
  )
  const notesByDay = new Map<string, Array<NoteTask>>()
  for (const task of notes.tasks)
    notesByDay.set(task.dueDate, [
      ...(notesByDay.get(task.dueDate) ?? []),
      task,
    ])
  const dayNotes = notesByDay.get(selected) ?? []
  const moveTodo = useLocalMutation('moveTodoToDate')
  const [moving, setMoving] = useState<Moving | null>(null)
  const startMove = (next: Moving) => {
    void Haptics.selectionAsync()
    setMoving(next)
  }
  const moveTo = (key: string) => {
    if (!moving) return
    if (key < today) return showToast('Pick today or a later day.', 'error')
    setMoving(null)
    moving
      .move(key)
      .then(() =>
        showToast(
          `“${moving.title}” moved to ${format(new Date(`${key}T12:00`), 'd MMMM')}`,
        ),
      )
      .catch((error: unknown) => showToast(errorText(error), 'error'))
  }
  const loading = useFirstSync()
  const page = usePaged(dayTodos, selected)
  const shift = (amount: number) => {
    void Haptics.selectionAsync()
    const next = addMonths(month, amount)
    state$.month.set(monthKey(next))
    state$.selected.set(dateKey(next))
  }

  return (
    <Screen
      title={format(month, 'MMMM')}
      subtitle={`${format(month, 'yyyy')} · Make space for what’s ahead`}
    >
      <Docket>
        {moving && (
          <View
            accessibilityLiveRegion="polite"
            className="flex-row items-center gap-3 border-b border-hairline bg-primary/10 py-2 pl-4 pr-2"
          >
            <Text
              numberOfLines={2}
              className="min-w-0 flex-1 text-[14px] text-foreground"
            >
              Tap a new day for “{moving.title}”
            </Text>
            <Button
              label="Cancel"
              variant="ghost"
              size="sm"
              onPress={() => setMoving(null)}
            />
          </View>
        )}
        <View className="flex-row items-center justify-between gap-2 border-b border-hairline px-4 py-3">
          <IconButton
            icon={ChevronLeft}
            label="Previous month"
            onPress={() => shift(-1)}
          />
          <Button
            label="Today"
            variant="ghost"
            size="sm"
            onPress={() => {
              state$.month.set(monthKey(now))
              state$.selected.set(today)
            }}
          />
          <IconButton
            icon={ChevronRight}
            label="Next month"
            onPress={() => shift(1)}
          />
        </View>
        <View className="flex-row px-3 pb-3 pt-5">
          {WEEKDAYS.map((day, i) => (
            <Caption key={i} className="flex-1 text-center font-sans-semibold">
              {day}
            </Caption>
          ))}
        </View>
        {weeks.map((week) => (
          <View key={dateKey(week[0])} className="flex-row px-3">
            {week.map((day) => {
              const key = dateKey(day)
              const items = byDay.get(key) ?? []
              const active = key === selected
              const late = items.filter((t) => t.status === 'overdue').length
              const open = items.filter((t) => t.status === 'pending').length
              const done = items.filter((t) => t.status === 'completed').length
              const noted = notesByDay.get(key)?.length ?? 0
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    void Haptics.selectionAsync()
                    moveTo(key)
                    state$.selected.set(key)
                    if (!isSameMonth(day, month))
                      state$.month.set(monthKey(day))
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${format(day, 'EEEE d MMMM')}, ${items.length + noted} todos`}
                  className="min-h-16 flex-1 items-center gap-1.5 py-2"
                >
                  <View
                    className={cn(
                      'size-9 items-center justify-center rounded-2xl',
                      active && 'bg-primary',
                      !active && isToday(day) && 'border border-primary',
                    )}
                  >
                    <Text
                      className={cn(
                        'text-[15px] font-sans-medium',
                        active
                          ? 'text-primary-foreground'
                          : isSameMonth(day, month)
                            ? 'text-foreground'
                            : 'text-muted-foreground',
                      )}
                    >
                      {format(day, 'd')}
                    </Text>
                  </View>
                  {/* The day's load: late takes colour, the rest is ink density. */}
                  <View className="flex-row gap-0.5">
                    {late > 0 && <Dot color={theme.destructive} />}
                    {open > 0 && <Dot color={theme.foreground} />}
                    {done > 0 && <Dot color={theme.success} />}
                    {noted > 0 && <Dot color={theme.primary} />}
                  </View>
                </Pressable>
              )
            })}
          </View>
        ))}
        <View className="flex-row flex-wrap justify-center gap-x-4 gap-y-2 border-t border-hairline px-4 py-3">
          {[
            { label: 'Overdue', color: theme.destructive },
            { label: 'To do', color: theme.foreground },
            { label: 'Done', color: theme.success },
            { label: 'Notes', color: theme.primary },
          ].map(({ label, color }) => (
            <View key={label} className="flex-row items-center gap-1.5">
              <Dot color={color} />
              <Text className="text-[11px] text-muted-foreground">{label}</Text>
            </View>
          ))}
        </View>
      </Docket>

      <Docket>
        <DocketHeader
          label={format(new Date(`${selected}T12:00`), 'EEEE d MMMM')}
          count={dayTodos.length + dayNotes.length}
          action={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add a todo on this day"
              onPress={() =>
                router.push({
                  pathname: '/todo/edit',
                  params: { date: selected },
                })
              }
              className="ml-2 size-11 items-center justify-center rounded-2xl bg-primary/10 active:opacity-70"
            >
              <Plus size={18} color={theme.primary} />
            </Pressable>
          }
        />
        {loading ? (
          <RowsSkeleton rows={3} />
        ) : dayTodos.length + dayNotes.length === 0 ? (
          <DocketEmpty>Nothing due. Tap + to plan something.</DocketEmpty>
        ) : (
          <>
            {/* Where each task lives, once the day has tasks from both apps. */}
            {dayNotes.length > 0 && dayTodos.length > 0 && (
              <SectionLabel label="To-do" count={dayTodos.length} />
            )}
            {page.visible.map((todo) => (
              <TodoRow
                key={todo._id}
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
            ))}
            <LoadMore remaining={page.remaining} onPress={page.more} />
            {dayNotes.length > 0 && (
              <SectionLabel label="From Notes" count={dayNotes.length} />
            )}
            {dayNotes.map((task) => (
              <NoteTaskRow
                key={`${task.noteId}:${task.entryId}`}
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
            ))}
          </>
        )}
      </Docket>
    </Screen>
  )
}

/** A heading inside the day's list: which app these tasks live in. */
function SectionLabel({ label, count }: { label: string; count: number }) {
  return (
    <View
      accessibilityRole="header"
      className="flex-row items-center justify-between border-t border-hairline px-4 pb-1.5 pt-3"
    >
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
    <View className="flex-row items-center gap-3 border-t border-hairline px-4 py-3">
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

function Dot({ color }: { color: string }) {
  return (
    <View
      className="size-1.5 rounded-full"
      style={{ backgroundColor: color }}
    />
  )
}
