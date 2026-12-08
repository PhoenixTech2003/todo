import { Text } from '@/components/typography'
import { isAfter, parse } from 'date-fns'
import { router } from 'expo-router'
import {
  CalendarDays,
  Clock,
  ListChecks,
  NotebookPen,
  Repeat,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Pressable, View, useWindowDimensions } from 'react-native'
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from 'react-native-reanimated'
import type { Todo } from '@/types/global'
import { Checkbox } from '@/components/ui'
import { useLocalMutation } from '@/state/hooks'
import { gutterTime } from '@/lib/todo-time'
import type { GutterTime, GutterTone } from '@/lib/todo-time'
import { priorityColor, useTheme } from '@/lib/theme'
import type { Palette } from '@/lib/theme'
import { cn } from '@/lib/cn'
import { showToast } from '@/state/ui'
import { useFromNotes } from './use-note-list-tasks'

/** Unticking puts a todo back where its due date says it belongs. */
export function nextStatus(todo: Todo): Todo['status'] {
  if (todo.status !== 'completed') return 'completed'
  if (!todo.dueDate) return 'pending'
  const due = parse(
    `${todo.dueDate} ${todo.dueTime ?? '23:59'}`,
    'yyyy-MM-dd HH:mm',
    new Date(),
  )
  return isAfter(new Date(), due) ? 'overdue' : 'pending'
}

/** Only the two states that need you today carry colour. */
export function gutterColor(theme: Palette, tone: GutterTone) {
  if (tone === 'late') return theme.destructive
  if (tone === 'now') return theme.primary
  if (tone === 'soon') return theme.foreground
  return theme.mutedForeground
}

export function TodoCheck({ todo, size }: { todo: Todo; size?: number }) {
  const theme = useTheme()
  const toggle = useLocalMutation('toggleTodoStatus')
  return (
    <Checkbox
      size={size}
      checked={todo.status === 'completed'}
      color={
        todo.priority && todo.priority !== 'none'
          ? priorityColor(theme, todo.priority)
          : undefined
      }
      label={`Mark ${todo.title} ${todo.status === 'completed' ? 'incomplete' : 'complete'}`}
      onChange={() =>
        toggle({ todoId: todo._id, status: nextStatus(todo) }).catch(
          (error: Error) => showToast(error.message, 'error'),
        )
      }
    />
  )
}

/** Compact cards with balanced padding; full text lives in the detail sheet. */
export function TodoRow({
  todo,
  showLocation = true,
  trailing,
  onPress,
  onLongPress,
  accessibilityHint = 'Opens the full todo details',
}: {
  todo: Todo
  showLocation?: boolean
  /** An action at the card's end, e.g. moving it to another day. */
  trailing?: ReactNode
  /** In place of opening the todo. */
  onPress?: () => void
  onLongPress?: () => void
  accessibilityHint?: string
}) {
  const theme = useTheme()
  const done = todo.status === 'completed'
  const location = showLocation ? todo.location : undefined
  const priority = todo.priority ?? 'none'
  const accent = done ? theme.mutedForeground : priorityColor(theme, priority)
  const fromNotes = useFromNotes()(todo)
  const hasMeta =
    priority !== 'none' ||
    !!location?.listId ||
    todo.subTasks.total > 0 ||
    fromNotes
  return (
    <TaskCard
      check={<TodoCheck todo={todo} />}
      title={todo.title}
      done={done}
      due={gutterTime(todo.dueDate, todo.dueTime, todo.status)}
      onPress={
        onPress ??
        (() =>
          router.push({ pathname: '/todo/[id]', params: { id: todo._id } }))
      }
      accessibilityHint={accessibilityHint}
      onLongPress={onLongPress}
      trailing={trailing}
      extra={
        todo.recurrence ? (
          <Repeat
            size={13}
            color={theme.mutedForeground}
            accessibilityLabel="Repeating task"
          />
        ) : undefined
      }
      meta={
        hasMeta ? (
          <>
            {priority !== 'none' && (
              <PriorityChip priority={priority} accent={accent} />
            )}
            {location?.listId && (
              <TaskChip
                label={location.listTitle ?? ''}
                accessibilityLabel={`List: ${location.listTitle}`}
                maxWidth={120}
              />
            )}
            {fromNotes && (
              <TaskChip
                icon={NotebookPen}
                label="Transferred"
                accessibilityLabel="Transferred from Notes"
                maxWidth={120}
              />
            )}
            {todo.subTasks.total > 0 && (
              <TaskChip
                icon={ListChecks}
                label={`${todo.subTasks.done}/${todo.subTasks.total}`}
                accessibilityLabel={`${todo.subTasks.done} of ${todo.subTasks.total} subtasks completed`}
                maxWidth={80}
              />
            )}
          </>
        ) : undefined
      }
    />
  )
}

/** A small bordered tag in a task card's meta row. */
export function TaskChip({
  icon: Icon,
  label,
  color,
  accessibilityLabel,
  maxWidth,
}: {
  icon?: LucideIcon
  label: string
  color?: string
  accessibilityLabel?: string
  maxWidth?: number
}) {
  const theme = useTheme()
  const tint = color ?? theme.mutedForeground
  return (
    <View
      className="min-w-0 shrink flex-row items-center gap-1 rounded-lg border px-2 py-1"
      style={{
        maxWidth,
        backgroundColor: theme.card,
        borderColor: theme.hairline,
      }}
      accessible
      accessibilityLabel={accessibilityLabel ?? label}
    >
      {Icon && <Icon size={11} color={tint} />}
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        className="shrink text-[11px] font-sans-medium"
        style={{ color: tint }}
      >
        {label}
      </Text>
    </View>
  )
}

/** A todo's priority, spelled out in its colour. */
export function PriorityChip({
  priority,
  accent,
}: {
  priority: 'low' | 'medium' | 'high'
  accent: string
}) {
  const theme = useTheme()
  return (
    <View
      className="min-w-0 shrink flex-row items-center gap-1.5 rounded-lg border px-2 py-1"
      style={{
        backgroundColor: `${accent}12`,
        borderColor: `${accent}30`,
      }}
    >
      <View className="size-1.5 rounded-full" style={{ backgroundColor: accent }} />
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        className="shrink text-[11px] font-sans-medium"
        style={{ color: theme.foreground }}
      >
        {priority === 'high'
          ? 'High priority'
          : priority === 'medium'
            ? 'Medium priority'
            : 'Low priority'}
      </Text>
    </View>
  )
}

/**
 * The card every todo-like item is drawn with: a check, a one-line title,
 * an optional one-line description and a meta row that ends in the due time.
 * Without a description or meta it collapses to a single line.
 */
export function TaskCard({
  check,
  title,
  description,
  done,
  due,
  extra,
  meta,
  trailing,
  onPress,
  onLongPress,
  accessibilityHint,
}: {
  check: ReactNode
  title: string
  description?: string
  done: boolean
  due: GutterTime
  /** Quiet markers shown inline before the due time, e.g. a repeat icon. */
  extra?: ReactNode
  /** Chips shown before the due time. */
  meta?: ReactNode
  /** An action at the card's end. */
  trailing?: ReactNode
  onPress?: () => void
  onLongPress?: () => void
  accessibilityHint?: string
}) {
  const theme = useTheme()
  const { fontScale } = useWindowDimensions()
  const scale = Math.max(1, fontScale)
  const compact = !description && !meta
  // A calendar and the day it is due, with its time when it has one — or,
  // for today, a clock and only the time.
  const dueColor = done ? theme.mutedForeground : gutterColor(theme, due.tone)
  const DueIcon =
    due.icon === 'clock' ? Clock : due.icon === 'calendar' ? CalendarDays : null
  const dueLabel = (
    <View
      className="ml-auto shrink-0 flex-row items-center gap-1"
      accessible
      accessibilityLabel={due.long}
    >
      {DueIcon && <DueIcon size={12} color={dueColor} />}
      <Text
        numberOfLines={1}
        className="text-right text-[12px] font-sans-medium"
        style={{ color: dueColor }}
      >
        {due.time ? `${due.short} · ${due.time}` : due.short}
      </Text>
    </View>
  )
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(120)}
      layout={LinearTransition.duration(220)}
    >
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityHint={accessibilityHint}
        className="mx-3 mb-3 flex-row items-center gap-3 overflow-hidden rounded-2xl border px-4 py-3 active:opacity-80"
        style={{
          backgroundColor: theme.taskBackground,
          borderColor: theme.hairline,
        }}
      >
        {check}
        <View
          className={cn(
            'min-w-0 flex-1',
            compact ? 'flex-row items-center gap-3' : 'gap-1',
          )}
        >
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            className={cn(
              'text-[16px] font-sans-medium leading-[24px]',
              compact && 'min-w-0 flex-1',
            )}
            // Done styling is a style, not a class: NativeWind keeps a mounted
            // row's old classes on Android, so an unchecked subtask stayed muted.
            style={{
              height: 24 * scale,
              color: done ? theme.mutedForeground : theme.foreground,
              textDecorationLine: done ? 'line-through' : 'none',
            }}
          >
            {title}
          </Text>
          {compact ? (
            <>
              {extra}
              {dueLabel}
            </>
          ) : null}
          {description ? (
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              className="text-[13px] leading-5"
              style={{ height: 20 * scale, color: theme.mutedForeground }}
            >
              {description}
            </Text>
          ) : null}
          {!compact && (
            <View
              className="flex-row items-center gap-2"
              style={{ height: 28 * scale }}
            >
              {extra}
              {meta}
              {dueLabel}
            </View>
          )}
        </View>
        {trailing}
      </Pressable>
    </Animated.View>
  )
}
