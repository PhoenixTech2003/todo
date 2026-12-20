import { countCompletedTasks } from '@todo/backend/progress'
import { TaskLevel } from '@/components/task-level'
import { Text } from '@/components/typography'
import { format } from 'date-fns'
import { router } from 'expo-router'
import {
  ArrowUpRight,
  GalleryVerticalEnd,
  LayoutList,
  Plus,
} from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { ProgressRing } from '@/components/progress-ring'
import { dailyOverview, overviewColors } from '@/lib/daily-overview'
import { useValue } from '@legendapp/state/react'
import {
  TodoFilterBar,
  useFilterArgs,
  useTodoFilters,
} from '@/components/todos/filters'
import { NoteTasksSection } from '@/components/todos/note-tasks-section'
import { useNoteListTasks } from '@/components/todos/use-note-list-tasks'
import { TodoSections } from '@/components/todos/todo-sections'
import { IconButton, Screen } from '@/components/ui'
import { useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import { usePlan } from '@/components/plan/use-plan'
import { FocusLink } from '@/components/focus/focus-link'
import { StoicCard } from '@/components/stoic/stoic-card'
import { Skeleton } from '@/components/paging'
import { useTheme } from '@/lib/theme'
import { useQuery } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { nounOf, teaser } from '@todo/backend/convex/wrapped/cards'
import { FRESH_MS } from '@/components/wrapped/use-wraps'

export default function Today() {
  const store = useReplica()
  const completedTasks = useValue(() => countCompletedTasks(store.records$.get()))
  // The replica's clock ticks every 30s, so the page rolls over at midnight.
  const now = new Date(useValue(store.clock$))
  const today = format(now, 'yyyy-MM-dd')
  const filters$ = useTodoFilters()
  const { args, status } = useFilterArgs(filters$)
  const { todos } = useLocalQuery('getTodosByDate', { date: today, ...args })
  const overdue = useLocalQuery('GetAllOverdueTodos', args)
  // Notes tasks due today and not yet transferred show here too.
  const notes = useNoteListTasks()
  const daily = useLocalQuery('getTodosByDate', { date: today }).todos
  const overview = dailyOverview(daily)
  const pending = todos.filter((t) => t.status === 'pending')
  const completed = todos.filter((t) => t.status === 'completed')

  return (
    <Screen
      toolbar={<TodoFilterBar filters$={filters$} />}
      title="Today"
      subtitle={format(now, 'EEEE, d MMMM')}
      actions={
        <IconButton
          icon={Plus}
          tone="primary"
          label="Add a todo for today"
          onPress={() =>
            router.push({ pathname: '/todo/edit', params: { date: today } })
          }
        />
      }
    >
      <View
        className="overflow-hidden rounded-[28px] p-6"
        style={{
          backgroundColor: overviewColors.background,
          borderWidth: 1,
          borderColor: overviewColors.border,
        }}
      >
        <View className="flex-row items-center gap-3">
          <View className="min-w-0 flex-1 gap-3">
            <Text
              className="font-sans-medium text-[9px] uppercase tracking-[2px]"
              style={{ color: overviewColors.primary }}
            >
              DAILY OVERVIEW
            </Text>
            <Text
              className="text-[27px] font-sans-medium leading-8 tracking-[-0.8px]"
              style={{ color: overviewColors.foreground }}
            >
              {overview.headline}
            </Text>
          </View>
          <ProgressRing completed={overview.completed} total={daily.length} />
        </View>
        <View
          className="my-3 flex-row flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t pt-4"
          style={{ borderColor: overviewColors.border }}
        >
          <Text className="text-[12px]" style={{ color: overviewColors.muted }}>
            <Text style={{ color: overviewColors.foreground }}>
              {overview.remaining}
            </Text>{' '}
            to do ·{' '}
            <Text style={{ color: overviewColors.foreground }}>
              {overview.completed}
            </Text>{' '}
            complete
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Plan a task for today"
            onPress={() =>
              router.push({ pathname: '/todo/edit', params: { date: today } })
            }
            className="min-h-11 flex-row items-center gap-1"
          >
            <Text
              className="text-[12px] font-sans-semibold"
              style={{ color: overviewColors.primary }}
            >
              Plan your day
            </Text>
            <ArrowUpRight size={16} color={overviewColors.primary} />
          </Pressable>
        </View>
        <TaskLevel completed={completedTasks} />
      </View>
      <PlanLink />
      <StoicCard />
      <FocusLink />
      <WrappedLink now={now.getTime()} />
      <NoteTasksSection
        notes={notes}
        dueDate={today}
        {...args}
        status={status}
      />
      <TodoSections
        resetKey={args}
        overdue={overdue}
        pending={pending}
        completed={completed}
        status={status}
        empty="Nothing left for today."
      />
    </Screen>
  )
}

/** Where finished weeks and months are told as stories; news for a few days. */
function WrappedLink({ now }: { now: number }) {
  const wraps = useQuery(api.wrapped.queries.list, {})
  const theme = useTheme()
  const latest = wraps?.[0]
  const fresh = latest && now - latest.generatedAt < FRESH_MS ? latest : undefined
  if (wraps === undefined) return null
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() =>
        router.push(
          fresh ? { pathname: '/wrapped/[id]', params: { id: fresh._id } } : '/wrapped',
        )
      }
      className="min-h-16 flex-row items-center gap-3 rounded-[24px] border border-hairline bg-card px-5 py-4 active:bg-muted"
    >
      <GalleryVerticalEnd
        size={18}
        color={fresh ? theme.primary : theme.mutedForeground}
      />
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-sans-semibold text-foreground">
          {fresh ? `Your ${nounOf(fresh)} is wrapped` : 'Wrapped'}
        </Text>
        <Text className="text-[12px] text-muted-foreground" numberOfLines={2}>
          {fresh ? teaser(fresh.stats) : 'See how this week and month are going'}
        </Text>
      </View>
      <ArrowUpRight size={16} color={theme.mutedForeground} />
    </Pressable>
  )
}

/** Where the day's 3-3-3 plan and tomorrow's draft live. */
function PlanLink() {
  const { overview } = usePlan()
  const theme = useTheme()
  const accepted = overview?.today?.status === 'accepted'
  const draft = overview?.tomorrow?.status === 'draft'
  // The same card in outline until the plan loads, so its wording never flips.
  if (overview === undefined)
    return (
      <View
        accessibilityLabel="Loading your plan"
        accessibilityRole="progressbar"
        className="min-h-16 flex-row items-center gap-3 rounded-[24px] border border-hairline bg-card px-5 py-4"
      >
        <Skeleton width={18} height={18} radius={5} />
        <View className="min-w-0 flex-1 gap-2">
          <Skeleton width="55%" height={14} />
          <Skeleton width="80%" height={10} />
        </View>
      </View>
    )
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/plan')}
      className="min-h-16 flex-row items-center gap-3 rounded-[24px] border border-hairline bg-card px-5 py-4 active:bg-muted"
    >
      <LayoutList
        size={18}
        color={draft ? theme.primary : theme.mutedForeground}
      />
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-sans-semibold text-foreground">
          {draft
            ? 'Tomorrow’s plan is ready to review'
            : accepted
              ? 'Today’s 3-3-3 plan'
              : 'Plan today'}
        </Text>
        <Text className="text-[12px] text-muted-foreground">
          {accepted
            ? 'See how today’s plan is going'
            : 'First 3 hours, 3 urgent tasks, 3 maintenance tasks'}
        </Text>
      </View>
      <ArrowUpRight size={16} color={theme.mutedForeground} />
    </Pressable>
  )
}
