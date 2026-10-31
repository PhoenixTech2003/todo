import { useQuery } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { hoursAndMinutes } from '@todo/backend/convex/pomodoro/timer'
import { Timer } from 'lucide-react'
import type { Todo } from '@/types/global'

/** The focus time this task has had, and its whole series if it repeats. */
export function FocusTime({ todo }: { todo: Todo }) {
  const seriesId = todo.seriesId ?? (todo.recurrence ? todo._id : undefined)
  const time = useQuery(api.pomodoro.queries.forTask, {
    taskId: todo._id,
    seriesId,
  })
  if (!time?.seriesMinutes) return null
  return (
    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Timer className="size-3.5" />
      {hoursAndMinutes(time.minutes)} of focus, {time.pomos}{' '}
      {time.pomos === 1 ? 'pomodoro' : 'pomodoros'}
      {seriesId && ` · ${hoursAndMinutes(time.seriesMinutes)} across the series`}
    </p>
  )
}
