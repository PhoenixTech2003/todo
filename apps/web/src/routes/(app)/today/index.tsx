import { createFileRoute } from '@tanstack/react-router'
import { AnimatePresence } from 'motion/react'
import { format } from 'date-fns'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { zodValidator } from '@tanstack/zod-adapter'
import { z } from 'zod'
import { useLocalQuery, useNow } from '@/state/hooks'
import { DailyHabits, FocusShortcut } from '@/components/app/day/daily-tools'
import '@/components/app/day/today.css'
import { TodoCard } from '@/components/app/todos/todo-card'
import { StateHandler } from '@/components/app/state-handler'
import {
  Docket,
  DocketEmpty,
  DocketRowsSkeleton,
} from '@/components/app/docket'
import { TodoSectionHeading } from '@/components/app/todos/section-heading'
import { MoneyToday } from '@/components/app/todos/money-today'
import { StoicToday } from '@/components/app/stoic/stoic-today'
import { NoteTasksSection } from '@/components/app/todos/note-tasks-section'
import { useNoteListTasks } from '@/hooks/use-note-list-tasks'
import { CreateCalendarTaskDialog } from '@/components/app/calendar/create-calendar-task-dialog'
import { TodoFilters } from '@/components/app/todo-filters'
import { Button } from '@/components/ui/button'

const todaySearchSchema = z.object({
  priority: z.enum(['all', 'high', 'medium', 'low', 'none']).optional(),
  status: z.enum(['all', 'pending', 'completed', 'overdue']).optional(),
})
export const Route = createFileRoute('/(app)/today/')({
  validateSearch: zodValidator(todaySearchSchema),
  component: TodayPage,
})

function TodayPage() {
  const now = useNow()
  const today = format(now, 'yyyy-LL-dd')
  const { priority, status } = Route.useSearch()
  const navigate = Route.useNavigate()
  const data = useLocalQuery('getTodosByDate', {
    date: today,
    priority: priority === 'all' ? undefined : priority,
  })
  const overdueTodos = useLocalQuery('GetAllOverdueTodos', {
    priority: priority === 'all' ? undefined : priority,
  })

  // Notes tasks due today and not yet transferred show here too.
  const notes = useNoteListTasks()

  const [createOpen, setCreateOpen] = useState(false)

  const all = useLocalQuery('getTodosByDate', { date: today }).todos
  const done = all.filter((t) => t.status === 'completed').length
  const hour = now.getHours()
  const period =
    hour < 5 || hour >= 20
      ? 'night'
      : hour >= 17
        ? 'evening'
        : hour >= 12
          ? 'afternoon'
          : 'morning'
  const todos = data.todos
  const pendingTodos = todos.filter((t) => t.status === 'pending')
  const completedTodos = todos.filter((t) => t.status === 'completed')

  return (
    <div className="daily">
      <header className="day-sky" data-time={period}>
        <time dateTime={today}>{format(now, 'EEEE, MMMM d')}</time>
        <h1>{period === 'night' ? 'Good evening' : `Good ${period}`}</h1>
        <div className="flex items-center gap-3 text-sm font-medium">
          <progress
            className="day-progress"
            aria-label="Today's tasks completed"
            value={done}
            max={all.length || 1}
          />
          <span aria-live="polite">
            {all.length
              ? `${done} of ${all.length} tasks done`
              : 'No tasks scheduled yet'}
          </span>
        </div>
      </header>
      <div className="daily-columns">
        <div className="daily-list">
          <div className="daily-list-head">
            <header className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-bold">Today</h2>
              <div className="flex shrink-0 items-center gap-2">
                <TodoFilters
                  priority={priority}
                  status={status}
                  onChange={(next) =>
                    navigate({
                      search: (prev) => ({ ...prev, ...next }),
                      replace: true,
                    })
                  }
                />
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="size-4" />
                  Add task
                </Button>
              </div>
            </header>

            <CreateCalendarTaskDialog
              key={today}
              date={new Date(`${today}T00:00`)}
              open={createOpen}
              onOpenChange={setCreateOpen}
            />
          </div>
          <div className="space-y-4 pb-8">
            <MoneyToday today={today} />
            <NoteTasksSection
              notes={notes}
              dueDate={today}
              priority={priority}
              status={status}
            />
            {(status === 'overdue' ||
              ((!status || status === 'all') && overdueTodos.length > 0)) && (
              <Docket>
                <TodoSectionHeading
                  tone="overdue"
                  title="Overdue"
                  count={overdueTodos.length}
                />
                <StateHandler
                  isLoading={false}
                  isError={false}
                  error={null}
                  isEmpty={overdueTodos.length === 0}
                  emptyState={
                    <DocketEmpty>
                      Nothing overdue. You&apos;re on top of it.
                    </DocketEmpty>
                  }
                  errorTitle="Failed to load overdue tasks"
                  errorDescription="An error occurred. Please try again."
                >
                  <AnimatePresence mode="popLayout">
                    {overdueTodos.map((todo) => (
                      <TodoCard key={todo._id} todo={todo} />
                    ))}
                  </AnimatePresence>
                </StateHandler>
              </Docket>
            )}

            {(!status || status === 'all' || status === 'pending') && (
              <Docket>
                <TodoSectionHeading
                  tone="pending"
                  title="To do"
                  count={pendingTodos.length}
                />
                <StateHandler
                  isLoading={false}
                  isError={false}
                  error={null}
                  isEmpty={pendingTodos.length === 0}
                  loadingSkeleton={<DocketRowsSkeleton />}
                  emptyState={
                    <DocketEmpty>
                      {priority && priority !== 'all'
                        ? 'No matching tasks.'
                        : all.length
                          ? 'All caught up.'
                          : 'Add your first task above.'}
                    </DocketEmpty>
                  }
                  errorTitle="Failed to load pending tasks"
                  errorDescription="An error occurred. Please try again."
                >
                  <AnimatePresence mode="popLayout">
                    {pendingTodos.map((todo) => (
                      <TodoCard key={todo._id} todo={todo} showDate={false} />
                    ))}
                  </AnimatePresence>
                </StateHandler>
              </Docket>
            )}

            {(status === 'completed' ||
              ((!status || status === 'all') && completedTodos.length > 0)) && (
              <Docket>
                <TodoSectionHeading
                  tone="completed"
                  title="Completed"
                  count={completedTodos.length}
                />
                <StateHandler
                  isLoading={false}
                  isError={false}
                  error={null}
                  isEmpty={completedTodos.length === 0}
                  loadingSkeleton={<DocketRowsSkeleton rows={2} />}
                  emptyState={
                    <DocketEmpty>No completed tasks yet.</DocketEmpty>
                  }
                  errorTitle="Failed to load completed tasks"
                  errorDescription="An error occurred. Please try again."
                >
                  <AnimatePresence mode="popLayout">
                    {completedTodos.map((todo) => (
                      <TodoCard key={todo._id} todo={todo} showDate={false} />
                    ))}
                  </AnimatePresence>
                </StateHandler>
              </Docket>
            )}
          </div>
        </div>
        <aside className="daily-tools grid gap-4" aria-label="Daily routine">
          <FocusShortcut />
          <DailyHabits today={today} />
          <StoicToday />
        </aside>
      </div>
    </div>
  )
}
