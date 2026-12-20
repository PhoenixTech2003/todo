import { createFileRoute } from '@tanstack/react-router'
import { AnimatePresence } from 'motion/react'
import { format } from 'date-fns'
import { formatForDisplay } from '@tanstack/react-hotkeys'
import { useDebouncer } from '@tanstack/react-pacer'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Plus, Search } from 'lucide-react'
import { zodValidator } from '@tanstack/zod-adapter'
import { z } from 'zod'
import { useLocalMutation, useLocalQuery, useNow } from '@/state/hooks'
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

import { SearchInput } from '@/components/app/search-box'
import { Button } from '@/components/ui/button'

const todaySearchSchema = z.object({
  searchTerm: z.string().optional(),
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
  const { searchTerm, priority, status } = Route.useSearch()
  const navigate = Route.useNavigate()
  const data = useLocalQuery('getTodosByDate', {
    date: today,
    searchTerm,
    priority: priority === 'all' ? undefined : priority,
  })
  const overdueTodos = useLocalQuery('GetAllOverdueTodos', {
    searchTerm,
    priority: priority === 'all' ? undefined : priority,
  })

  // Notes tasks due today and not yet transferred show here too.
  const notes = useNoteListTasks()

  const [localSearch, setLocalSearch] = useState(searchTerm ?? '')
  const [searchOpen, setSearchOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const pendingSearchRef = useRef<string | null>(null)

  useEffect(() => {
    const urlValue = searchTerm ?? ''
    if (
      pendingSearchRef.current !== null &&
      urlValue !== pendingSearchRef.current
    ) {
      return
    }
    pendingSearchRef.current = null
    setLocalSearch(urlValue)
  }, [searchTerm])

  const handleSearch = (q: string) => {
    pendingSearchRef.current = q
    navigate({
      search: (prev) => ({ ...prev, searchTerm: q }),
      replace: true,
    })
  }
  const debouncer = useDebouncer(handleSearch, {
    wait: 200,
  })

  const onSearchChange = (q: string) => {
    setLocalSearch(q)
    debouncer.maybeExecute(q)
  }

  const create = useLocalMutation('createTodo')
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
      <SearchInput
        searchTerm={localSearch}
        onSearch={onSearchChange}
        open={searchOpen}
        onOpenChange={setSearchOpen}
        alwaysVisible={false}
        showTodoFilters={true}
        allowedStatuses={['pending', 'completed', 'overdue']}
        priority={priority ?? 'all'}
        onPriorityChange={(val) => {
          navigate({
            search: (prev) => ({ ...prev, priority: val as typeof priority }),
            replace: true,
          })
        }}
        status={status ?? 'all'}
        onStatusChange={(val) => {
          navigate({
            search: (prev) => ({ ...prev, status: val as typeof status }),
            replace: true,
          })
        }}
      />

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
          <header className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold">Today</h2>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-2 rounded-md px-3 text-xs"
                onClick={() => setSearchOpen(true)}
                aria-label="Open search"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline text-xs text-muted-foreground">
                  {formatForDisplay('Mod+K')}
                </span>
              </Button>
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

          <form
            className="quick-entry"
            onSubmit={(e) => {
              e.preventDefault()
              const input = e.currentTarget.elements.namedItem(
                'task',
              ) as HTMLInputElement
              const title = input.value.trim()
              if (!title) return
              void create({ title, dueDate: today, priority: 'none' })
              input.value = ''
            }}
          >
            <Plus size={18} />
            <input
              name="task"
              aria-label="Quick add task"
              placeholder="What needs doing?"
              required
              maxLength={256}
            />
            <button aria-label="Save task">
              <ArrowRight size={18} />
            </button>
          </form>
          <div className="space-y-4 pb-8">
            <MoneyToday today={today} />
            <NoteTasksSection
              notes={notes}
              dueDate={today}
              searchTerm={searchTerm}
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
                      {searchTerm || (priority && priority !== 'all')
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
