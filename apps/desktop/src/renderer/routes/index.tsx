import { useValue } from '@legendapp/state/react'
import { Link, createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { ListChecks } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { FocusBridge } from '@/components/app/focus/focus-bridge'
import { useFocus } from '@/components/app/focus/use-focus'
import { SyncIndicator } from '@/components/app/sync-indicator'
import { useLocalMutation, useLocalQuery, useNow } from '@/state/hooks'
import { allRecords, isLive } from '@/state/model'
import { ReplicaProvider, useReplica } from '@/state/provider'
import { getLocalUserId } from '@/state/session'
import { Island } from '~/island/Island'
import { Timer } from '~/island/Timer'

export const Route = createFileRoute('/')({
  beforeLoad: async ({ context }) => {
    if (!context.isAuthenticated && (navigator.onLine || !(await getLocalUserId()))) {
      throw redirect({ to: '/signup', search: { redirectUrl: '/' } })
    }
  },
  component: () => (
    <ReplicaProvider>
      <FocusBridge />
      <IslandHome />
    </ReplicaProvider>
  ),
})

function IslandHome() {
  const now = useNow()
  const date = format(now, 'yyyy-MM-dd')
  const { todos } = useLocalQuery('getTodosByDate', { date })
  const create = useLocalMutation('createTodo')
  const toggle = useLocalMutation('toggleTodoStatus')
  const navigate = useNavigate()
  const replica = useReplica()
  const completed = useValue(() => {
    const records = replica.records$.get()
    return allRecords(records).filter((r) => r.kind === 'todos' && r.status === 'completed' && isLive(records, r))
      .length
  })
  return (
    <Island
      day={now}
      quests={todos}
      completed={completed}
      add={(title) => create({ title, dueDate: date, priority: 'none' })}
      toggle={(quest) =>
        toggle({ todoId: quest._id, status: quest.status === 'completed' ? 'pending' : 'completed' })
      }
      open={(todoId) => void navigate({ to: '/todos/$todoId', params: { todoId } })}
      actions={
        <>
          <SyncIndicator />
          <Link className="glass switch-view" to="/today">
            <ListChecks /> List view
          </Link>
        </>
      }
      timer={<IslandTimer />}
    />
  )
}

function IslandTimer() {
  const { timer, remainingMs, start, pause, resume, stop } = useFocus()
  const report = () => toast.error('Could not update the focus timer')
  return (
    <Timer
      timer={timer}
      remainingMs={remainingMs}
      onToggle={() => {
        const action = timer?.status === 'running' ? pause() : timer?.status === 'idle' ? start() : resume()
        void action.catch(report)
      }}
      onStop={() => void stop().catch(report)}
    />
  )
}
