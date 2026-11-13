import { Text } from '@/components/typography'
import { useEffect, useState } from 'react'
import { useAction } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { router } from 'expo-router'
import { Pressable, View } from 'react-native'
import * as Haptics from 'expo-haptics'
import {
  ArrowDown,
  ArrowUp,
  Check,
  CornerDownRight,
  FolderOpen,
  NotebookPen,
  Plus,
  Search,
  Shuffle,
  Timer,
  X,
} from 'lucide-react-native'
import {
  move,
  options,
  reason,
  removeAt,
  swapAt,
} from '@todo/backend/convex/planner/edit'
import { SLOT_SIZE } from '@todo/backend/convex/planner/rank'
import { bySubtaskOrder } from '@todo/backend/convex/todos/order'
import type { Doc } from '@todo/backend/convex/_generated/dataModel'
import type { Slots } from '@todo/backend/convex/planner/edit'
import type { Slot } from '@todo/backend/convex/planner/rank'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import type { Plan } from './use-plan'
import { priorityColor, useTheme } from '@/lib/theme'
import type { Palette } from '@/lib/theme'
import { cn } from '@/lib/cn'
import { Checkbox } from '@/components/ui'
import { nextStatus } from '@/components/todos/todo-row'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'
import { useStartFocus } from '@/components/focus/use-focus'
import { gutterTime } from '@/lib/todo-time'
import type { GutterTone } from '@/lib/todo-time'

export const BLOCKS: Array<{
  slot: Slot
  title: string
  /** For the day bar, where there is little room. */
  short: string
  ink: (theme: Palette) => string
}> = [
  {
    slot: 'deep',
    title: 'First 3 hours',
    short: 'First 3 hours',
    ink: (t) => t.primary,
  },
  {
    slot: 'important',
    title: '3 important but urgent tasks',
    short: 'Urgent',
    ink: (t) => t.medium,
  },
  {
    slot: 'rest',
    title: '3 maintenance tasks',
    short: 'Maintenance',
    ink: (t) => t.success,
  },
]

type Item = {
  key: string
  title: string
  meta: string
  note?: string
  /** `Workspace › List` the task is filed in. */
  location?: string
  priorityInk?: string
  /** Its subtasks as the draft saw them, for a task To-do can't show live. */
  subtasks?: Array<SubRow>
  done?: boolean
  /** The todo, subtask or habit an accepted plan's entry stands for. */
  todoId?: string
  subTaskId?: string
  habitId?: string
  /** A subtask's task, by title. */
  parent?: string
}

/** A subtask as the plan shows it, live from To-do or from the draft. */
type SubRow = {
  key: string
  title: string
  priority?: Doc<'subTasks'>['priority']
  dueDate?: string
  dueTime?: string
  completed: boolean
  /** Set when it can be ticked off here. */
  subTaskId?: string
}

const PRIORITY_LABEL = { high: 'High', medium: 'Medium', low: 'Low' } as const

/** Hex colour at an alpha, for tints of a block's ink. */
const tint = (hex: string, alpha: number) =>
  `${hex}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}`

/**
 * A 3-3-3 day: a bar of nine segments to read at a glance, then each block
 * on a timeline: the first 3 hours' task, 3 important but urgent tasks and
 * 3 maintenance tasks, all on the same numbered card. Tap an entry to
 * change it, or long-press it on a day under way, where a tap opens the todo.
 */
export function PlanBlocks({
  plan,
  editable,
  done,
  onChange,
}: {
  plan: Plan
  editable: boolean
  done?: Record<string, boolean>
  onChange?: (slots: Slots) => void
}) {
  const theme = useTheme()
  const [selected, setSelected] = useState<string | null>(null)
  const refreshNotes = useAction(api.planner.actions.refreshNotes)
  // Brings in what was brainstormed since the draft, so the chooser offers it.
  useEffect(() => {
    if (editable && plan.status !== 'denied')
      void refreshNotes({ planId: plan._id }).catch(() => {})
  }, [plan._id, plan.status, editable, refreshNotes])
  const byKey = new Map(plan.candidates.map((c) => [c.key, c]))
  const habits = new Map(plan.habits.map((h) => [h.id, h]))
  const change = (slots: Slots | null) => {
    if (slots) onChange?.(slots)
    setSelected(null)
  }
  const choose = (slot: Slot, index: number) =>
    router.push({
      pathname: '/plan-choose',
      params: { date: plan.date, slot, index: String(index) },
    })

  const itemsOf = (slot: Slot): Array<Item> =>
    plan[slot].map((key) => {
      if (slot === 'rest') {
        const habit = habits.get(key)
        return {
          key,
          title: habit?.title ?? 'A removed habit',
          meta: habit?.focus ? 'Focus habit' : 'Habit',
          done: done?.[key],
          habitId: habit ? key : undefined,
        }
      }
      const c = byKey.get(key)
      return {
        key,
        title: c?.title ?? 'A removed task',
        meta: c ? reason(c, plan.date) : '',
        note: c?.note ? c.note.noteTitle || 'Notes' : undefined,
        location: c?.location ?? (c?.note ? 'No list yet' : undefined),
        priorityInk: c ? priorityColor(theme, c.priority) : undefined,
        subtasks: plan.candidates
          .filter((s) => s.parent?.key === key)
          .map((s) => ({
            key: s.key,
            title: s.title,
            priority: s.priority,
            dueDate: s.dueDate,
            completed: false,
          }))
          .sort(bySubtaskOrder),
        done:
          c?.todoId || c?.subTaskId
            ? done?.[(c.todoId ?? c.subTaskId)!]
            : undefined,
        todoId: c?.todoId,
        subTaskId: c?.subTaskId,
        parent: c?.parent?.title,
      }
    })
  const items = {
    deep: itemsOf('deep'),
    important: itemsOf('important'),
    rest: itemsOf('rest'),
  }

  /** The tools for the selected entry, shown under it. */
  const tools = (slot: Slot, index: number) => {
    const count = plan[slot].length
    if (!editable || selected !== `${slot}:${index}`) return null
    return (
      <View className="mt-2 flex-row flex-wrap gap-2">
        <Tool
          icon={Shuffle}
          label="Next best"
          disabled={!swapAt(plan, slot, index)}
          onPress={() => change(swapAt(plan, slot, index))}
        />
        <Tool
          icon={Search}
          label="Choose"
          onPress={() => choose(slot, index)}
        />
        {count > 1 && (
          <>
            <Tool
              icon={ArrowUp}
              label="Up"
              disabled={index === 0}
              onPress={() => change(move(plan, slot, index, index - 1))}
            />
            <Tool
              icon={ArrowDown}
              label="Down"
              disabled={index === count - 1}
              onPress={() => change(move(plan, slot, index, index + 1))}
            />
          </>
        )}
        <Tool
          icon={X}
          label="Remove"
          danger
          onPress={() => change(removeAt(plan, slot, index))}
        />
      </View>
    )
  }
  const select = (slot: Slot, index: number) =>
    editable
      ? () =>
          setSelected(
            selected === `${slot}:${index}` ? null : `${slot}:${index}`,
          )
      : undefined
  const add = (slot: Slot) =>
    editable && options(plan, slot).length
      ? () => choose(slot, plan[slot].length)
      : undefined

  // A day under way: its entries tick off and open like the todos they are.
  const day = done ? plan.date : undefined
  const deep = items.deep.at(0)
  return (
    <View className="gap-8">
      <DayBar items={items} tracking={!!done} />

      <View>
        {/* The day's spine, from the first block to the last. */}
        <View
          className="absolute bottom-4 left-[7px] top-4 w-px"
          style={{ backgroundColor: theme.border }}
        />
        <View className="gap-9">
          <Block block={BLOCKS[0]}>
            {deep ? (
              <View>
                <EntryCard
                  index={0}
                  item={deep}
                  ink={BLOCKS[0].ink(theme)}
                  onPress={select('deep', 0)}
                  day={day}
                />
                {tools('deep', 0)}
              </View>
            ) : (
              <OpenSlot
                index={0}
                label={
                  plan.candidates.some((c) => c.priority === 'high')
                    ? 'Choose the one task worth your best hours'
                    : 'No high-priority task is open'
                }
                onPress={add('deep')}
              />
            )}
          </Block>

          <Block block={BLOCKS[1]}>
            <View className="gap-2">
              {Array.from({ length: SLOT_SIZE.important }, (_, index) => {
                const item = items.important.at(index)
                return item ? (
                  <View key={item.key}>
                    <EntryCard
                      index={index}
                      item={item}
                      ink={BLOCKS[1].ink(theme)}
                      onPress={select('important', index)}
                      day={day}
                    />
                    {tools('important', index)}
                  </View>
                ) : (
                  <OpenSlot
                    key={`open-${index}`}
                    index={index}
                    label={index === items.important.length ? 'Open slot' : ''}
                    onPress={
                      index === items.important.length
                        ? add('important')
                        : undefined
                    }
                  />
                )
              })}
            </View>
          </Block>

          <Block block={BLOCKS[2]}>
            <View className="gap-2">
              {Array.from({ length: SLOT_SIZE.rest }, (_, index) => {
                const item = items.rest.at(index)
                return item ? (
                  <View key={item.key}>
                    <EntryCard
                      index={index}
                      item={item}
                      ink={BLOCKS[2].ink(theme)}
                      onPress={select('rest', index)}
                      day={day}
                    />
                    {tools('rest', index)}
                  </View>
                ) : (
                  <OpenSlot
                    key={`open-${index}`}
                    index={index}
                    label={
                      index === items.rest.length
                        ? plan.habits.length
                          ? 'Add a habit'
                          : 'No habits yet'
                        : ''
                    }
                    onPress={
                      index === items.rest.length ? add('rest') : undefined
                    }
                  />
                )
              })}
            </View>
          </Block>
        </View>
      </View>
    </View>
  )
}

/** Nine hours in three groups, coloured as they fill (and as they get done). */
function DayBar({
  items,
  tracking,
}: {
  items: Record<Slot, Array<Item>>
  tracking: boolean
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View className="flex-row gap-2">
        {BLOCKS.map((block) => {
          const list = items[block.slot]
          const ink = block.ink(theme)
          const cells =
            block.slot === 'deep'
              ? [0, 1, 2].map(() => list.at(0))
              : [0, 1, 2].map((i) => list.at(i))
          return (
            <View key={block.slot} className="flex-1 flex-row gap-1">
              {cells.map((item, i) => (
                <View
                  key={i}
                  className="h-2.5 flex-1 rounded-full"
                  style={{
                    backgroundColor: !item
                      ? theme.sunken
                      : tracking && !item.done
                        ? tint(ink, 0.3)
                        : ink,
                  }}
                />
              ))}
            </View>
          )
        })}
      </View>
      <View className="mt-2 flex-row gap-2">
        {BLOCKS.map((block) => (
          <Text
            key={block.slot}
            numberOfLines={1}
            className="flex-1 text-[11px] text-muted-foreground"
          >
            {block.short}
          </Text>
        ))}
      </View>
    </View>
  )
}

function Block({
  block,
  children,
}: {
  block: (typeof BLOCKS)[number]
  children: ReactNode
}) {
  const theme = useTheme()
  const ink = block.ink(theme)
  return (
    <View className="pl-8">
      <View
        className="absolute left-0 top-1 size-[15px] rounded-full"
        style={{
          backgroundColor: ink,
          borderWidth: 3,
          borderColor: theme.background,
        }}
      />
      <Text className="mb-3 text-[18px] font-sans-bold tracking-tight text-foreground">
        {block.title}
      </Text>
      {children}
    </View>
  )
}

/** Every entry in every block: the same card, numbered within its block. */
function EntryCard({
  index,
  item,
  ink,
  onPress,
  day,
}: {
  index: number
  item: Item
  ink: string
  onPress?: () => void
  /** The accepted plan's date: the entry can then be ticked off and opened. */
  day?: string
}) {
  const subTask = useLocalQuery('getSubTask', {
    subTaskId: item.subTaskId ?? '',
  })
  // A planned subtask opens as part of its todo.
  const parentTodo = useLocalQuery('getTodo', {
    todoId: item.todoId ?? subTask?.todoId ?? '',
  })
  const todo = item.subTaskId ? null : parentTodo
  const { subtasks: live } = useLocalQuery('GetAllSubtasks', {
    todoId: todo?._id ?? '',
  })
  // A task in To-do shows its subtasks as they are now; one from Notes, as
  // the draft saw them.
  const subtasks: Array<SubRow> = todo
    ? live.map((s) => ({
        key: s._id,
        title: s.title,
        priority: s.priority,
        dueDate: s.dueDate,
        dueTime: s.dueTime,
        completed: s.completed,
        subTaskId: s._id,
      }))
    : (item.subtasks ?? [])
  const toggleTodo = useLocalMutation('toggleTodoStatus')
  const toggleSubTask = useLocalMutation('toggleSubTask')
  const toggleHabit = useLocalMutation('toggleHabitCompletion')
  const startFocus = useStartFocus()
  const focusable = subTask ?? todo
  const theme = useTheme()
  const tickable =
    !!day && item.done !== undefined && (!!item.habitId || !!todo || !!subTask)
  const tick = () => {
    if (!day || item.done === undefined) return
    void Haptics.selectionAsync()
    const write = item.habitId
      ? toggleHabit({ habitId: item.habitId, date: day, completed: !item.done })
      : subTask
        ? toggleSubTask({ subTaskId: subTask._id, completed: !item.done })
        : todo
          ? toggleTodo({ todoId: todo._id, status: nextStatus(todo) })
          : null
    write?.catch((error: Error) => showToast(error.message, 'error'))
  }
  // On a day under way, a todo's or habit's card opens its sheet; a long
  // press changes it.
  const opens = todo ?? (subTask ? parentTodo : null)
  const page =
    day && opens
      ? () => router.push({ pathname: '/todo/[id]', params: { id: opens._id } })
      : day && item.habitId
        ? () =>
            router.push({
              pathname: '/habit/[id]',
              params: { id: item.habitId! },
            })
        : undefined
  const open = page ?? onPress
  return (
    <Pressable
      disabled={!open}
      onPress={open}
      onLongPress={page ? onPress : undefined}
      accessibilityRole={open ? 'button' : undefined}
      accessibilityHint={
        day && opens
          ? onPress
            ? 'Opens the full todo details. Long-press to change this entry'
            : 'Opens the full todo details'
          : open
            ? 'Shows ways to change this entry'
            : undefined
      }
      className="min-h-16 rounded-[18px] border border-hairline bg-card px-4 py-3.5 active:bg-muted"
    >
      <View className="flex-row items-center gap-3.5">
        {item.done !== undefined ? (
          tickable ? (
            <Pressable
              onPress={tick}
              hitSlop={10}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.done }}
              accessibilityLabel={`Mark ${item.title} ${item.done ? 'not done' : 'done'}`}
            >
              <DoneMark done={item.done} ink={ink} />
            </Pressable>
          ) : (
            <DoneMark done={item.done} ink={ink} />
          )
        ) : (
          <View
            className="size-7 items-center justify-center rounded-full"
            style={{ backgroundColor: tint(ink, 0.15) }}
          >
            <Text className="text-[12px] font-sans-bold" style={{ color: ink }}>
              {index + 1}
            </Text>
          </View>
        )}
        <View className="min-w-0 flex-1">
          <Text
            numberOfLines={2}
            className="text-[15px] font-sans-semibold"
            style={{
              color: item.done ? theme.mutedForeground : theme.foreground,
              textDecorationLine: item.done ? 'line-through' : 'none',
            }}
          >
            {subTask?.title ?? todo?.title ?? item.title}
          </Text>
          <Meta item={item} />
        </View>
        {day && focusable && !item.done && (
          <Pressable
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Focus on ${focusable.title}`}
            onPress={() =>
              startFocus({ id: focusable._id, title: focusable.title })
            }
          >
            <Timer size={18} color={theme.mutedForeground} />
          </Pressable>
        )}
      </View>
      <PlanSubtasks rows={subtasks} ink={ink} />
    </Pressable>
  )
}

/**
 * A task's subtasks, in the order subtasks keep everywhere: open first, then
 * by priority and due date. Each carries its priority stroke and label and
 * the gutter of time its todo keeps; those in To-do tick off right here.
 */
function PlanSubtasks({ rows, ink }: { rows: Array<SubRow>; ink: string }) {
  const toggle = useLocalMutation('toggleSubTask')
  const theme = useTheme()
  if (!rows.length) return null
  const finished = rows.filter((row) => row.completed).length
  // Colours are styles: NativeWind renders some colour classes wrongly on
  // Android, and keeps a mounted row's old classes.
  const dueInk: Record<GutterTone, string> = {
    late: theme.destructive,
    now: theme.primary,
    soon: theme.foreground,
    later: theme.mutedForeground,
    none: theme.mutedForeground,
  }
  return (
    <View className="ml-[42px] mt-3 border-t border-hairline pt-3">
      <View className="mb-1 flex-row items-center gap-3">
        <Text
          className="text-[11px] font-sans-semibold uppercase tracking-wide"
          style={{ color: theme.mutedForeground }}
        >
          Subtasks
        </Text>
        <View
          className="h-1 max-w-24 flex-1 overflow-hidden rounded-full"
          style={{ backgroundColor: theme.muted }}
        >
          <View
            className="h-full rounded-full"
            style={{
              width: `${(finished / rows.length) * 100}%`,
              backgroundColor: ink,
            }}
          />
        </View>
        <Text className="text-[11px]" style={{ color: theme.mutedForeground }}>
          {finished} of {rows.length} done
        </Text>
      </View>
      {[...rows].sort(bySubtaskOrder).map((row) => {
        const due = gutterTime(row.dueDate, row.dueTime)
        const priority =
          row.priority && row.priority !== 'none' ? row.priority : undefined
        const hue = priorityColor(theme, priority)
        const subTaskId = row.subTaskId
        return (
          <View
            key={row.key}
            className="min-h-9 flex-row items-center gap-2.5 py-1.5"
            style={{ opacity: row.completed ? 0.6 : 1 }}
          >
            <View
              className="h-[18px] w-[3px] rounded-full"
              style={{ backgroundColor: priority ? hue : 'transparent' }}
            />
            {subTaskId ? (
              <Checkbox
                size={18}
                color={ink}
                checked={row.completed}
                label={`Mark ${row.title} ${row.completed ? 'incomplete' : 'complete'}`}
                onChange={(completed) =>
                  toggle({ subTaskId, completed }).catch((error: Error) =>
                    showToast(error.message, 'error'),
                  )
                }
              />
            ) : (
              // A ring, not a box: a Notes task's subtasks tick off once it
              // is in To-do.
              <View
                className="size-[18px] rounded-full"
                style={{
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: theme.controlBorder,
                }}
              />
            )}
            <Text
              numberOfLines={2}
              className="flex-1 text-[13px] leading-[18px]"
              style={{
                color: row.completed ? theme.mutedForeground : theme.foreground,
                textDecorationLine: row.completed ? 'line-through' : 'none',
              }}
            >
              {row.title}
            </Text>
            {priority && (
              <View
                className="rounded px-1.5 py-px"
                style={{ backgroundColor: tint(hue, 0.14) }}
              >
                <Text
                  className="text-[10px] font-sans-semibold"
                  style={{ color: hue }}
                >
                  {PRIORITY_LABEL[priority]}
                </Text>
              </View>
            )}
            <Text
              accessibilityLabel={due.long}
              className="w-11 text-right text-[11px] font-sans-semibold"
              style={{
                color: row.completed ? theme.mutedForeground : dueInk[due.tone],
                opacity: due.tone === 'none' ? 0.4 : 1,
              }}
            >
              {due.short}
            </Text>
          </View>
        )
      })}
    </View>
  )
}

function Meta({ item }: { item: Item }) {
  const theme = useTheme()
  return (
    <View className="mt-1 flex-row flex-wrap items-center gap-x-3 gap-y-1">
      <View className="max-w-full flex-row items-center gap-1.5">
        {item.priorityInk && (
          <View
            className="size-2 rounded-full"
            style={{ backgroundColor: item.priorityInk }}
          />
        )}
        <Text
          numberOfLines={2}
          className="shrink text-[12px] text-muted-foreground"
        >
          {item.meta}
        </Text>
      </View>
      {item.parent && (
        <View className="max-w-full flex-row items-center gap-1">
          <CornerDownRight size={11} color={theme.mutedForeground} />
          <Text
            numberOfLines={1}
            className="shrink text-[12px] text-muted-foreground"
          >
            {item.parent}
          </Text>
        </View>
      )}
      {item.location && (
        <View className="max-w-full flex-row items-center gap-1">
          <FolderOpen size={11} color={theme.mutedForeground} />
          <Text
            numberOfLines={1}
            className="shrink text-[12px] text-muted-foreground"
          >
            {item.location}
          </Text>
        </View>
      )}
      {item.note !== undefined && (
        <View className="max-w-full flex-row items-center gap-1">
          <NotebookPen size={11} color={theme.mutedForeground} />
          <Text
            numberOfLines={1}
            className="shrink text-[12px] text-muted-foreground"
          >
            {item.note === 'Notes' ? 'From Notes' : item.note}
          </Text>
        </View>
      )}
    </View>
  )
}

function DoneMark({ done, ink }: { done: boolean; ink: string }) {
  const theme = useTheme()
  return (
    <View
      accessibilityLabel={done ? 'Done' : 'Not done yet'}
      className="size-7 items-center justify-center rounded-full"
      style={{
        borderWidth: 2,
        borderColor: done ? ink : theme.controlBorder,
        backgroundColor: done ? ink : 'transparent',
      }}
    >
      {done && (
        <Check size={14} strokeWidth={3} color={theme.checkboxForeground} />
      )}
    </View>
  )
}

function OpenSlot({
  label,
  onPress,
  index,
}: {
  label: string
  onPress?: () => void
  index: number
}) {
  const theme = useTheme()
  return (
    <Pressable
      disabled={!onPress}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      className={cn(
        'flex-row items-center gap-3 rounded-[18px] border border-dashed border-control-border px-4 active:bg-muted',
        'min-h-16',
        !onPress && 'opacity-50',
      )}
    >
      <View className="size-7 items-center justify-center rounded-full border border-dashed border-control-border">
        <Text className="text-[12px] text-muted-foreground">{index + 1}</Text>
      </View>
      {onPress && <Plus size={16} color={theme.mutedForeground} />}
      <Text className="text-[14px] text-muted-foreground">{label}</Text>
    </Pressable>
  )
}

function Tool({
  icon: Icon,
  label,
  disabled,
  danger,
  onPress,
}: {
  icon: LucideIcon
  label: string
  disabled?: boolean
  danger?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const color = danger ? theme.destructive : theme.foreground
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className={cn(
        'min-h-11 flex-row items-center gap-1.5 rounded-full bg-muted px-3.5 active:opacity-70',
        disabled && 'opacity-40',
      )}
    >
      <Icon size={14} color={color} />
      <Text className="text-[13px] font-sans-medium" style={{ color }}>
        {label}
      </Text>
    </Pressable>
  )
}
