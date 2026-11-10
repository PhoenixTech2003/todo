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
  SendHorizontal,
  Wallet,
} from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Pressable, SectionList, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useValue } from '@legendapp/state/react'
import { TodoRow } from '@/components/todos/todo-row'
import { Caption } from '@/components/ui'
import { dateKey } from '@/lib/calendar-month'
import { priorityColor, useTheme } from '@/lib/theme'
import { RowsSkeleton, useFirstSync } from '@/components/paging'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import type { Todo } from '@/types/global'
import { useNoteCalendar } from '@/components/calendar/use-note-calendar'
import type { NoteTask } from '@/components/calendar/use-note-calendar'
import { useMoneyCalendar } from '@/components/calendar/use-money-calendar'
import type { MoneyItem } from '@/components/calendar/use-money-calendar'
import { CalendarDialog } from '@/components/calendar/calendar-dialog'
import { errorText } from '@/components/plan/use-plan'
import { showToast } from '@/state/ui'

/** How far ahead of the chosen day the timeline reaches. */
const HORIZON_DAYS = 365
/** The floating tab bar: its tabs, padding and outline, above the safe area. */
const DOCK_HEIGHT = 82

/** A task waiting for its new day, picked in the calendar dialog. */
type Moving = { title: string; move: (dueDate: string) => Promise<unknown> }

type Row =
  | { kind: 'todo'; todo: Todo }
  | { kind: 'note'; task: NoteTask }
  | { kind: 'money'; item: MoneyItem }
  | { kind: 'label'; label: string; count: number }
  | { kind: 'empty' }
type Day = { date: string; count: number; data: Array<Row> }

/** One day of the timeline: its todos, then its Notes tasks, labelled once both are there. */
function rowsFor(todos: Array<Todo>, notes: Array<NoteTask>, money: Array<MoneyItem>): Array<Row> {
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
    ...(money.length
      ? [{ kind: 'label', label: 'From Money', count: money.length } as const]
      : []),
    ...money.map((item) => ({ kind: 'money', item }) as const),
    ...(todos.length + notes.length + money.length === 0
      ? [{ kind: 'empty' } as const]
      : []),
  ]
}

/**
 * The days ahead as one timeline: a rail runs down the left with a bubble at
 * each date, and each date heading pins to the top while its tasks scroll by
 * until the next date takes its place. The calendar button jumps the
 * timeline to any day.
 */
export default function Calendar() {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const now = new Date(useValue(useReplica().clock$))
  const today = dateKey(now)
  // The first day on the timeline: today, or the day picked in the calendar.
  const [from, setFrom] = useState(today)
  const to = dateKey(addDays(parseISO(from), HORIZON_DAYS))
  // Every dated task, so the calendar can mark days in any month.
  const { todos } = useLocalQuery('getTodosForDateRange', {
    startDate: '0000-01-01',
    endDate: '9999-12-31',
  })
  const notes = useNoteCalendar('0000-01-01', '9999-12-31')
  const money = useMoneyCalendar()
  const moveTodo = useLocalMutation('moveTodoToDate')
  const loading = useFirstSync()
  const [dialog, setDialog] = useState<
    { kind: 'jump' } | { kind: 'move'; moving: Moving } | null
  >(null)

  const marked = new Set([
    ...todos.flatMap((todo) => (todo.dueDate ? [todo.dueDate] : [])),
    ...notes.tasks.map((task) => task.dueDate),
    ...money.items.map((item) => item.dueDate),
  ])
  const byDay = new Map<
    string,
    { todos: Array<Todo>; notes: Array<NoteTask>; money: Array<MoneyItem> }
  >([[from, { todos: [], notes: [], money: [] }]])
  const dayOf = (date: string) => {
    const day = byDay.get(date) ?? { todos: [], notes: [], money: [] }
    byDay.set(date, day)
    return day
  }
  const shown = (date?: string | null) => !!date && date >= from && date <= to
  for (const todo of todos)
    if (shown(todo.dueDate)) dayOf(todo.dueDate!).todos.push(todo)
  for (const task of notes.tasks)
    if (shown(task.dueDate)) dayOf(task.dueDate).notes.push(task)
  for (const item of money.items)
    if (shown(item.dueDate)) dayOf(item.dueDate).money.push(item)
  const days: Array<Day> = [...byDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, day]) => ({
      date,
      count: day.todos.length + day.notes.length + day.money.length,
      data: rowsFor(day.todos, day.notes, day.money),
    }))

  const startMove = (moving: Moving) => {
    void Haptics.selectionAsync()
    setDialog({ kind: 'move', moving })
  }
  const pick = (key: string) => {
    const current = dialog
    setDialog(null)
    if (current?.kind === 'jump') return setFrom(key)
    if (current?.kind !== 'move') return
    current.moving
      .move(key)
      .then(() =>
        showToast(
          `“${current.moving.title}” moved to ${format(parseISO(key), 'd MMMM')}`,
        ),
      )
      .catch((error: unknown) => showToast(errorText(error), 'error'))
  }
  // Above the floating tab bar, with a little air between them.
  const floating = Math.max(insets.bottom, 12) + DOCK_HEIGHT + 16

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      {loading ? (
        <View className="pt-4">
          <RowsSkeleton rows={5} />
        </View>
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
          contentContainerStyle={{
            paddingHorizontal: 8,
            paddingBottom: floating + 72,
          }}
          renderSectionHeader={({ section }) => (
            <DayHeading
              date={section.date}
              today={today}
              count={section.count}
              first={section.date === days[0]?.date}
            />
          )}
          renderItem={({ item }) => (
            <Railed>
              {item.kind === 'label' ? (
                <SectionLabel label={item.label} count={item.count} />
              ) : item.kind === 'empty' ? (
                <Caption className="px-3 pb-5 text-[13px]">
                  Nothing due. Tap + to plan something.
                </Caption>
              ) : item.kind === 'money' ? (
                <MoneyItemRow
                  item={item.item}
                  onMarkPaid={() =>
                    money
                      .markPaid(item.item)
                      .then(() =>
                        showToast(`“${item.item.title}” marked paid in Money`),
                      )
                      .catch((error: unknown) =>
                        showToast(errorText(error), 'error'),
                      )
                  }
                />
              ) : item.kind === 'todo' ? (
                <TodoRow
                  todo={item.todo}
                  trailing={
                    item.todo.status !== 'completed' && (
                      <MoveButton
                        title={item.todo.title}
                        onPress={() =>
                          startMove({
                            title: item.todo.title,
                            move: (dueDate) =>
                              moveTodo({ todoId: item.todo._id, dueDate }),
                          })
                        }
                      />
                    )
                  }
                />
              ) : (
                <NoteTaskRow
                  task={item.task}
                  onMove={() =>
                    startMove({
                      title: item.task.title,
                      move: (dueDate) => notes.moveToDate(item.task, dueDate),
                    })
                  }
                  onTransfer={() =>
                    notes
                      .transfer(item.task)
                      .then(() =>
                        showToast(
                          `“${item.task.title}” transferred to ${item.task.listId ? 'To-do' : 'the inbox'}`,
                        ),
                      )
                      .catch((error: unknown) =>
                        showToast(errorText(error), 'error'),
                      )
                  }
                  onRemove={() =>
                    notes
                      .removeFromDate(item.task)
                      .then(() =>
                        showToast(`“${item.task.title}” removed from the day`),
                      )
                      .catch((error: unknown) =>
                        showToast(errorText(error), 'error'),
                      )
                  }
                />
              )}
            </Railed>
          )}
        />
      )}

      <View
        pointerEvents="box-none"
        className="absolute right-5 flex-row items-center gap-3"
        style={{ bottom: floating }}
      >
        {from !== today && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setFrom(today)}
            className="h-11 items-center justify-center rounded-full border border-control-border bg-card px-4 active:opacity-80"
          >
            <Text className="text-[13px] font-sans-semibold text-foreground">
              Back to today
            </Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go to a date"
          onPress={() => {
            void Haptics.selectionAsync()
            setDialog({ kind: 'jump' })
          }}
          className="size-14 items-center justify-center rounded-full bg-primary active:opacity-80"
          style={{
            shadowColor: '#000',
            shadowOpacity: 0.25,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
            elevation: 6,
          }}
        >
          <CalendarDays size={22} color={theme.primaryForeground} />
        </Pressable>
      </View>

      <CalendarDialog
        open={dialog !== null}
        title={
          dialog?.kind === 'move'
            ? `Move “${dialog.moving.title}” to…`
            : 'Go to a date'
        }
        value={from}
        today={today}
        earliest={dialog?.kind === 'move' ? today : undefined}
        marked={marked}
        onPick={pick}
        onClose={() => setDialog(null)}
      />
    </View>
  )
}

/** The rail's column: the line that joins one day to the next. */
const RAIL = 'w-7 items-center'

/** A row of the timeline, with the rail running past it on the left. */
function Railed({ children }: { children: ReactNode }) {
  const theme = useTheme()
  return (
    <View className="flex-row">
      <View className={RAIL}>
        <View
          className="w-0.5 flex-1"
          style={{ backgroundColor: theme.border }}
        />
      </View>
      <View className="min-w-0 flex-1">{children}</View>
    </View>
  )
}

/**
 * A date on the timeline: its bubble sits on the rail, and the heading pins to
 * the top while the day's tasks scroll by.
 */
function DayHeading({
  date,
  today,
  count,
  first,
}: {
  date: string
  today: string
  count: number
  /** The rail starts at the first day's bubble. */
  first: boolean
}) {
  const theme = useTheme()
  const day = parseISO(date)
  const isToday = date === today
  const relative = isToday
    ? 'Today'
    : date === dateKey(addDays(parseISO(today), 1))
      ? 'Tomorrow'
      : null
  return (
    <View
      accessibilityRole="header"
      className="flex-row items-stretch"
      style={{ backgroundColor: theme.background }}
    >
      <View className={RAIL}>
        <View
          className="h-[26px] w-0.5"
          style={{ backgroundColor: first ? 'transparent' : theme.border }}
        />
        <View
          className="size-3.5 rounded-full border-2"
          style={{
            borderColor: date < today ? theme.mutedForeground : theme.primary,
            backgroundColor: isToday ? theme.primary : theme.background,
          }}
        />
        <View
          className="w-0.5 flex-1"
          style={{ backgroundColor: theme.border }}
        />
      </View>
      <View className="min-w-0 flex-1 flex-row items-center gap-3 pb-3 pl-1 pr-3 pt-4">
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

/** A bill or loan repayment from Money; bills that ask first can be marked paid here. */
function MoneyItemRow({
  item,
  onMarkPaid,
}: {
  item: MoneyItem
  onMarkPaid: () => void
}) {
  const theme = useTheme()
  return (
    <View
      className="mx-3 mb-3 flex-row items-center gap-3 rounded-2xl border px-4 py-3"
      style={{ backgroundColor: theme.taskBackground, borderColor: theme.hairline }}
    >
      <Wallet size={18} color={theme.mutedForeground} />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[15px] font-sans-medium text-foreground">
          {item.title}
        </Text>
        <Caption numberOfLines={1}>
          {item.income ? '+' : ''}
          {item.amount} · Money / {item.kind === 'bill' ? (item.autoPost ? 'Posts by itself' : 'Bill') : 'Loan'}
        </Caption>
      </View>
      {item.kind === 'bill' && !item.autoPost && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mark ${item.title} paid in Money`}
          onPress={onMarkPaid}
          className="h-9 items-center justify-center rounded-full border border-control-border px-3 active:opacity-70"
        >
          <Text className="text-[13px] font-sans-medium text-foreground">Mark paid</Text>
        </Pressable>
      )}
    </View>
  )
}

/** A brainstorming task still in its note, which can be moved or taken off the day. */
function NoteTaskRow({
  task,
  onMove,
  onRemove,
  onTransfer,
}: {
  task: NoteTask
  onMove: () => void
  onRemove: () => void
  onTransfer: () => void
}) {
  const theme = useTheme()
  const accent =
    task.priority === 'none'
      ? theme.mutedForeground
      : priorityColor(theme, task.priority)
  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: '/note-task',
          params: { noteId: task.noteId, entryId: task.entryId },
        })
      }
      accessibilityHint="Opens the task from Notes"
      className="mx-3 mb-3 flex-row items-center gap-3 rounded-2xl border px-4 py-3 active:opacity-80"
      style={{
        backgroundColor: theme.taskBackground,
        borderColor: theme.hairline,
        borderLeftWidth: task.priority === 'none' ? undefined : 3,
        borderLeftColor: task.priority === 'none' ? undefined : accent,
      }}
    >
      <NotebookPen size={18} color={accent} />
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
      {/* A note that names no list sends its tasks to the inbox. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Transfer ${task.title} to ${task.listId ? 'To-do' : 'the inbox'}`}
        hitSlop={8}
        onPress={onTransfer}
        className="-mr-2 size-9 items-center justify-center rounded-xl active:opacity-70"
      >
        <SendHorizontal size={18} color={theme.mutedForeground} />
      </Pressable>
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
    </Pressable>
  )
}
