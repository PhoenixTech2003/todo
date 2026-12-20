import {
  Island,
  IslandProvider,
  Progress,
  Timer,
  landmarks,
} from '@todo/island'
import {
  countCompletedTasks,
  plantStage,
  taskProgress,
  taskXP,
} from '@todo/island/progress'
import { useEffect, useRef, useState } from 'react'
import { useValue } from '@legendapp/state/react'
import { Link, useLocation, useNavigate } from '@tanstack/react-router'
import { Compass, Maximize2, Minimize2, X } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { DockedContext } from './docked'
import { appNavItems } from './destinations'
import type { ReactNode } from 'react'
import { useFocus } from '@/components/app/focus/use-focus'
import { useLocalMutation, useLocalQuery, useNow } from '@/state/hooks'
import { useReplica, useSyncStatus } from '@/state/provider'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import './workspace.css'

const home = { to: '/today', hash: 'island' } as const

export function IslandWorkspace({
  children,
  tools,
  welcome,
}: {
  children: ReactNode
  tools: ReactNode
  welcome: ReactNode
}) {
  const atHome = useLocation({
    select: (location) =>
      location.pathname === home.to && location.hash === home.hash,
  })
  const replica = useReplica()
  const completed = useValue(() => countCompletedTasks(replica.records$.get()))
  const sync = useSyncStatus()
  const last = useRef(completed)
  useEffect(() => {
    const previous = last.current
    last.current = completed
    if (previous + 1 !== completed || atHome || sync === 'loading') return
    const { level, xp } = taskProgress(completed)
    toast.success(xp ? `+${taskXP} XP` : `Level up! Level ${level}`, {
      id: 'task-xp',
      duration: 1600,
    })
  }, [completed, atHome, sync])

  const now = useNow()
  const date = format(now, 'yyyy-MM-dd')
  const { todos } = useLocalQuery('getTodosByDate', { date })
  const habits = useLocalQuery('getHabitsWithStatus', { today: date })
  const create = useLocalMutation('createTodo')
  const toggle = useLocalMutation('toggleTodoStatus')
  const navigate = useNavigate()
  const path = useLocation({ select: (location) => location.pathname })
  const selected = habits.find((h) => path === '/habits/' + h._id)
  const stages = (selected ? [selected] : habits).map(plantStage)
  const [expanded, setExpanded] = useState(false)
  const [menu, setMenu] = useState(false)
  const closeButton = useRef<HTMLAnchorElement>(null)
  const places = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (atHome) {
      setExpanded(false)
      return
    }
    setMenu(false)
    closeButton.current?.focus({ preventScroll: true })
    // Let the frontmost editor, search bar or dialog consume Escape first.
    function escape(event: KeyboardEvent) {
      if (
        event.key !== 'Escape' ||
        event.defaultPrevented ||
        document.querySelector(
          '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], .fixed input[type="search"]',
        )
      )
        return
      if (
        event.target instanceof Element &&
        event.target.closest('input, textarea, [contenteditable]')
      )
        return
      event.preventDefault()
      void navigate(home)
    }
    window.addEventListener('keydown', escape, true)
    return () => {
      window.removeEventListener('keydown', escape, true)
      places.current?.focus({ preventScroll: true })
    }
  }, [atHome, navigate])

  const current = appNavItems.find((item) => path.startsWith(item.url))
  const title = path.startsWith('/todos/')
    ? 'Quest details'
    : path.startsWith('/notes/')
      ? 'Notes'
      : (current?.title ?? 'Connections')
  const place = landmarks.find((item) => item.path === current?.url)
  const fallback =
    path === '/plan'
      ? '/calendar'
      : path.startsWith('/connect')
        ? '/dashboard'
        : '/today'
  const destination = place ?? landmarks.find((item) => item.path === fallback)
  return (
    <IslandProvider>
      <div className="isle-workspace">
        <Island
          day={now}
          quests={todos}
          completed={completed}
          stages={stages}
          expanded={expanded}
          returnHome={() => void navigate(home)}
          destination={atHome ? undefined : destination}
          visit={(to) => void navigate({ to })}
          add={(name) =>
            create({ title: name, dueDate: date, priority: 'none' })
          }
          toggle={(quest) =>
            toggle({
              todoId: quest._id,
              status: quest.status === 'completed' ? 'pending' : 'completed',
            })
          }
          open={(todoId) =>
            void navigate({ to: '/todos/$todoId', params: { todoId } })
          }
          actions={
            <>
              <Popover open={menu} onOpenChange={setMenu}>
                <PopoverTrigger asChild>
                  <button
                    className="glass switch-view"
                    aria-label="Places"
                    ref={places}
                  >
                    <Compass />
                    <span>Places</span>
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  className="places-menu"
                  align="end"
                  sideOffset={12}
                >
                  {welcome}
                  <nav aria-label="Island destinations">
                    {appNavItems.map((item) => (
                      <Link
                        key={item.url}
                        to={item.url}
                        onClick={() => setMenu(false)}
                      >
                        <item.icon size={17} />
                        {item.title}
                        <span>
                          {landmarks.find((l) => l.path === item.url)?.name}
                        </span>
                      </Link>
                    ))}
                  </nav>
                  <div className="place-tools">{tools}</div>
                </PopoverContent>
              </Popover>
            </>
          }
          timer={<IslandTimer />}
        />
        {!atHome && (
          <section aria-label={title} className="place-backdrop">
            <div className="place-window" data-expanded={expanded}>
              <header className="place-bar">
                <Link
                  ref={closeButton}
                  {...home}
                  aria-label="Return to Ember Isle"
                  title="Return to Ember Isle (Esc)"
                >
                  <X size={19} />
                </Link>
                <strong>{place?.name ?? title}</strong>
                {current?.url === '/calendar' && (
                  <Link className="clock-link" to="/plan">
                    Plan
                  </Link>
                )}
                {current?.url === '/plan' && (
                  <Link className="clock-link" to="/calendar">
                    Calendar
                  </Link>
                )}
                <Progress completed={completed} compact />
                {expanded && <div className="place-tools">{tools}</div>}
                <button
                  className="window-size"
                  title={expanded ? 'Restore window' : 'Expand window'}
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                </button>
              </header>
              <div className="place-body">
                <nav aria-label="Island destinations">
                  {appNavItems.map((item) => (
                    <Link
                      key={item.url}
                      to={item.url}
                      title={item.title}
                      aria-label={item.title}
                      aria-current={item === current ? 'page' : undefined}
                    >
                      <item.icon size={19} />
                    </Link>
                  ))}
                </nav>
                <div
                  className="place-content"
                  data-page={path}
                  data-scroll-restoration-id="app-content"
                >
                  <DockedContext.Provider value={!expanded}>
                    {children}
                  </DockedContext.Provider>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </IslandProvider>
  )
}
function IslandTimer() {
  const navigate = useNavigate()
  const { timer, remainingMs, start, pause, resume, stop } = useFocus()
  const report = () => toast.error('Could not update the focus timer')
  return (
    <Timer
      timer={timer}
      remainingMs={remainingMs}
      onToggle={() => {
        const action =
          timer?.status === 'running'
            ? pause()
            : timer?.status === 'idle'
              ? start().then(() => navigate({ to: '/focus' }))
              : resume()
        void action.catch(report)
      }}
      onStop={() => void stop().catch(report)}
    />
  )
}
