import { format } from 'date-fns'
import { useValue } from '@legendapp/state/react'
import { createMMKV } from 'react-native-mmkv'
import { keepClockOffset, usePomodoro } from '@todo/backend/pomodoro'
import { useCallback, useEffect } from 'react'
import { router } from 'expo-router'
import type { TimerTask, Phase } from '@todo/backend/convex/pomodoro/timer'
import type { Palette } from '@/lib/theme'
import { useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import { showDialog, showToast } from '@/state/ui'

const clockStore = createMMKV({ id: 'todo-focus-clock' })
keepClockOffset(clockStore.getNumber('offset'), (offset) =>
  clockStore.set('offset', offset),
)

/** The shared timer for this device's calendar day. */
export function useFocus() {
  const store = useReplica()
  // The replica's clock ticks every 30s, so the day rolls over at midnight.
  const today = format(new Date(useValue(store.clock$)), 'yyyy-MM-dd')
  return { today, ...usePomodoro(today) }
}

/**
 * Ends the timer's run as soon as this device knows its task is done, finished
 * here or elsewhere, without waiting for that news to reach the server.
 */
export function useEndFinishedTask({ timer, endTask }: ReturnType<typeof useFocus>) {
  const taskId = timer?.task?.id
  const todo = useLocalQuery('getTodo', taskId ? { todoId: taskId } : 'skip')
  const part = useLocalQuery(
    'getSubTask',
    taskId ? { subTaskId: taskId } : 'skip',
  )
  const done = todo?.status === 'completed' || !!part?.completed
  useEffect(() => {
    if (taskId && done) void endTask(taskId).catch(() => {})
  }, [taskId, done, endTask])
}

/**
 * The open todos and subtasks the timer can count towards, and what a task ID
 * is: a subtask comes with the todo it belongs to.
 */
export function useFocusTasks(searchTerm?: string) {
  const todos = useLocalQuery('GetOpenTodos', { searchTerm })
  const subtasks = useLocalQuery('GetOpenSubTasks', undefined)
  const find = (id?: string) => {
    const subtask = id ? subtasks.find((s) => s._id === id) : undefined
    const todo = subtask?.parent ?? todos.find((t) => t._id === id)
    return { todo, subtask }
  }
  return { todos, subtasks, find }
}

export const phaseInk = (theme: Palette, phase: Phase) =>
  phase === 'focus'
    ? theme.primary
    : phase === 'shortBreak'
      ? theme.success
      : theme.medium

/** Starts a pomodoro, asking first about a task from today's first 3 hours. */
export function useStartFocus() {
  const { start, deep, today } = useFocus()
  return useCallback(
    (task?: TimerTask) => {
      const begin = (planDate?: string) => {
        start({ task, planDate }).catch((error: Error) =>
          showToast(error.message, 'error'),
        )
        router.push('/focus')
      }
      if (!task || deep?.taskId !== task.id) return begin()
      showDialog(
        'Track this against your first 3 hours?',
        deep.left
          ? `“${task.title}” is today’s first-3-hours task. You've done ${deep.done} of ${deep.target} pomodoros, with ${deep.left} left on your settings.`
          : `“${task.title}” is today’s first-3-hours task. You've already reached all ${deep.target} pomodoros.`,
        [
          { text: 'Just this task', onPress: () => begin() },
          { text: 'Track it', onPress: () => begin(today) },
        ],
      )
    },
    [start, deep, today],
  )
}
