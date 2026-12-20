import { useEffect, useRef } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { useValue } from '@legendapp/state/react'
import {
  Bot,
  CalendarDays,
  ChartNoAxesColumn,
  Inbox,
  Landmark,
  Layers,
  Leaf,
  ListChecks,
  Sun,
  Timer,
  TrendingUp,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  countCompletedTasks,
  perLevel,
  taskProgress,
  taskXP,
} from '@todo/backend/progress'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from '@/components/ui/sidebar'
import { useReplica, useSyncStatus } from '@/state/provider'
import { Wordmark } from '@/components/app/wordmark'

export const groups = [
  [
    { title: 'Today', url: '/today', icon: Sun },
    { title: 'Inbox', url: '/inbox', icon: Inbox },
    { title: 'Plan', url: '/plan', icon: ListChecks },
    { title: 'Calendar', url: '/calendar', icon: CalendarDays },
    { title: 'Workspaces', url: '/dashboard', icon: Layers },
  ],
  [
    { title: 'Focus', url: '/focus', icon: Timer },
    { title: 'Habits', url: '/habits', icon: Leaf },
    { title: 'Stoic', url: '/stoic', icon: Landmark },
    { title: 'Wrapped', url: '/wrapped', icon: ChartNoAxesColumn },
    { title: 'AI agents', url: '/connect/agent', icon: Bot },
  ],
] as const

export function AppSidebar() {
  const path = useLocation({ select: (location) => location.pathname })
  const { setOpenMobile } = useSidebar()
  const replica = useReplica()
  const completed = useValue(() => countCompletedTasks(replica.records$.get()))
  const sync = useSyncStatus()
  const last = useRef(completed)
  const { level, xp } = taskProgress(completed)
  useEffect(() => {
    const previous = last.current
    last.current = completed
    if (previous + 1 !== completed || sync === 'loading') return
    toast.success(xp ? `+${taskXP} XP` : `You reached level ${level}`, {
      id: 'task-xp',
      duration: 1600,
    })
  }, [completed, level, xp, sync])
  return (
    <Sidebar>
      <SidebarHeader className="px-6 pt-6 pb-5">
        <Link to="/today" onClick={() => setOpenMobile(false)}>
          <Wordmark />
        </Link>
      </SidebarHeader>
      <SidebarContent className="px-4">
        <nav aria-label="Main navigation">
          {groups.map((group) => (
            <div
              key={group[0].url}
              className="grid gap-1 py-4 first:pt-0 last:border-t"
            >
              {group.map(({ title, url, icon: Icon }) => {
                const active = path.startsWith(url)
                return (
                  <Link
                    key={url}
                    to={url}
                    onClick={() => setOpenMobile(false)}
                    aria-current={active ? 'page' : undefined}
                    className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] text-muted-foreground font-medium hover:bg-muted hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground aria-[current=page]:font-bold"
                  >
                    <Icon size={18} strokeWidth={active ? 2.25 : 1.75} />
                    {title}
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter className="px-6 pb-6">
        <div className="flex items-center justify-between gap-2 text-sm">
          <strong className="inline-flex items-center gap-2">
            <TrendingUp size={17} className="text-primary" />
            Level {level}
          </strong>
          <span className="text-xs text-muted-foreground tabular-nums">
            {xp} / {perLevel} XP
          </span>
        </div>
        <progress
          className="day-progress"
          value={xp}
          max={perLevel}
          aria-label="Progress to next level"
        />
      </SidebarFooter>
    </Sidebar>
  )
}
