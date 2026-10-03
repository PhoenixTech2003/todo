import { Text } from '@/components/typography'
import { isAfter, parse } from 'date-fns'
import { router } from 'expo-router'
import { ListChecks, Repeat } from 'lucide-react-native'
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
import type { GutterTone } from '@/lib/todo-time'
import { priorityColor, useTheme } from '@/lib/theme'
import type { Palette } from '@/lib/theme'
import { cn } from '@/lib/cn'
import { showToast } from '@/state/ui'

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
}: {
  todo: Todo
  showLocation?: boolean
}) {
  const theme = useTheme()
  const { fontScale } = useWindowDimensions()
  const scale = Math.max(1, fontScale)
  const due = gutterTime(todo.dueDate, todo.dueTime, todo.status)
  const done = todo.status === 'completed'
  const location = todo.location
  const priority = todo.priority ?? 'none'
  const accent = done ? theme.mutedForeground : priorityColor(theme, priority)
  const compact =
    !todo.description &&
    !todo.recurrence &&
    priority === 'none' &&
    !(showLocation && location?.listId) &&
    todo.subTasks.total === 0
  const dueLabel = (
    <Text
      numberOfLines={1}
      className="ml-auto shrink-0 text-right text-[12px] font-sans-medium"
      style={{
        color: done ? theme.mutedForeground : gutterColor(theme, due.tone),
      }}
      accessibilityLabel={due.long}
    >
      {due.short}
    </Text>
  )
  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(120)}
      layout={LinearTransition.duration(220)}
    >
      <Pressable
        onPress={() =>
          router.push({ pathname: '/todo/[id]', params: { id: todo._id } })
        }
        accessibilityHint="Opens the full todo details"
        className="mx-3 mb-3 flex-row items-center gap-3 overflow-hidden rounded-2xl border px-4 py-3 active:opacity-80"
        style={{
          backgroundColor: theme.taskBackground,
          borderColor: theme.hairline,
        }}
      >
        <TodoCheck todo={todo} />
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
              done && 'line-through',
            )}
            style={{
              height: 24 * scale,
              color: done ? theme.mutedForeground : theme.foreground,
            }}
          >
            {todo.title}
          </Text>
          {compact ? dueLabel : null}
          {todo.description ? (
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              className="text-[13px] leading-5"
              style={{ height: 20 * scale, color: theme.mutedForeground }}
            >
              {todo.description}
            </Text>
          ) : null}
          {todo.recurrence ? (
            <View
              className="flex-row items-center gap-2"
              style={{ height: 20 * scale }}
            >
              {todo.recurrence && (
                <Repeat
                  size={13}
                  color={theme.mutedForeground}
                  accessibilityLabel="Repeating task"
                />
              )}
            </View>
          ) : null}
          {!compact && (
            <View
              className="flex-row items-center gap-2"
              style={{ height: 28 * scale }}
            >
              {priority !== 'none' && (
                <View
                  className="min-w-0 shrink flex-row items-center gap-1.5 rounded-lg border px-2 py-1"
                  style={{
                    backgroundColor: `${accent}12`,
                    borderColor: `${accent}30`,
                  }}
                >
                  <View
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: accent }}
                  />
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
              )}
              {showLocation && location?.listId && (
                <View
                  className="min-w-0 shrink rounded-lg border px-2 py-1"
                  style={{
                    maxWidth: 120,
                    backgroundColor: theme.card,
                    borderColor: theme.hairline,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    accessibilityLabel={`List: ${location.listTitle}`}
                    className="text-[11px] font-sans-medium text-muted-foreground"
                  >
                    {location.listTitle}
                  </Text>
                </View>
              )}
              {todo.subTasks.total > 0 && (
                <View
                  className="min-w-0 shrink flex-row items-center gap-1 rounded-lg border px-2 py-1"
                  style={{
                    backgroundColor: theme.card,
                    borderColor: theme.hairline,
                    maxWidth: 80,
                  }}
                  accessible
                  accessibilityLabel={`${todo.subTasks.done} of ${todo.subTasks.total} subtasks completed`}
                >
                  <ListChecks size={11} color={theme.mutedForeground} />
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    className="shrink text-[11px] font-sans-medium text-muted-foreground"
                  >
                    {todo.subTasks.done}/{todo.subTasks.total}
                  </Text>
                </View>
              )}
              {dueLabel}
            </View>
          )}
        </View>
      </Pressable>
    </Animated.View>
  )
}
