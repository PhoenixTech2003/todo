import {
  Bot,
  CalendarDays,
  CheckCircleIcon,
  Flame,
  GalleryVerticalEnd,
  Home,
  Inbox,
  Landmark,
  LayoutList,
  Timer,
} from 'lucide-react'

export const appNavItems = [
  { title: 'Workspaces', url: '/dashboard', icon: Home },
  { title: 'Inbox', url: '/inbox', icon: Inbox },
  { title: 'Today', url: '/today', icon: CheckCircleIcon },
  { title: 'Plan', url: '/plan', icon: LayoutList },
  { title: 'Focus', url: '/focus', icon: Timer },
  { title: 'Calendar', url: '/calendar', icon: CalendarDays },
  { title: 'Habits', url: '/habits', icon: Flame },
  { title: 'Stoic', url: '/stoic', icon: Landmark },
  { title: 'Wrapped', url: '/wrapped', icon: GalleryVerticalEnd },
  { title: 'AI agents', url: '/connect/agent', icon: Bot },
] as const
