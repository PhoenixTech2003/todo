import { useEffect } from 'react'
import { format } from 'date-fns'
import { useValue } from '@legendapp/state/react'
import { keepClockOffset, usePomodoro } from '@todo/backend/pomodoro'
import { useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'

const CLOCK_OFFSET = 'focus-clock-offset'
if (typeof localStorage !== 'undefined')
  keepClockOffset(
    Number(localStorage.getItem(CLOCK_OFFSET) ?? undefined),
    (offset) => localStorage.setItem(CLOCK_OFFSET, String(offset)),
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
export function useEndFinishedTask() {
  const { timer, endTask } = useFocus()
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
export function useFocusTasks() {
  const todos = useLocalQuery('GetOpenTodos', {})
  const subtasks = useLocalQuery('GetOpenSubTasks', undefined)
  const find = (id?: string) => {
    const subtask = id ? subtasks.find((s) => s._id === id) : undefined
    const todo = subtask?.parent ?? todos.find((t) => t._id === id)
    return { todo, subtask }
  }
  return { todos, subtasks, find }
}

/** Each phase's ink, the same everywhere the timer is drawn. */
export const PHASE_INK = {
  focus: 'var(--primary)',
  shortBreak: 'var(--chart-3)',
  longBreak: 'var(--chart-2)',
} as const
