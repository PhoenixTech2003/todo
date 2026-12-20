import { Text } from '@/components/typography'
import { endOfWeek, format, startOfWeek, subDays } from 'date-fns'
import { router } from 'expo-router'
import {
  Bell,
  BellRing,
  Check,
  Flame,
  Plus,
  Target,
  X,
} from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated'
import { useObservable, useValue } from '@legendapp/state/react'
import { isDecaying } from '@todo/backend/convex/habits/xp'
import {
  CATEGORY_META,
  computeRun,
  getLevel,
} from '@/components/habits/habit-helpers'
import {
  Button,
  Checkbox,
  Docket,
  DocketHeader,
  EmptyState,
  IconButton,
  Caption,
  Screen,
  Segmented,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import {
  Pager,
  RowsSkeleton,
  useFirstSync,
  usePages,
} from '@/components/paging'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import { showDialog, showToast } from '@/state/ui'
import type { HabitWithStatus } from '@/types/global'

const WEEKS_SHOWN = 17

export default function Habits() {
  const view$ = useObservable<'check' | 'progress'>('check')
  const view = useValue(view$)
  const now = new Date(useValue(useReplica().clock$))
  const today = format(now, 'yyyy-MM-dd')
  const allHabits = useLocalQuery('getHabitsWithStatus', { today })
  const habits = allHabits.filter((h) => h.goal !== 'break')
  const breaking = allHabits.filter((h) => h.goal === 'break')
  const loading = useFirstSync()
  const page = usePages(habits)
  const done = habits.filter((h) =>
    h.frequency === 'weekly' ? h.checkedInThisWeek : h.completedToday,
  ).length
  const create = () => router.push('/habit-new')

  return (
    <Screen
      scene="meadow"
      title="Habits"
      subtitle={
        habits.length === 0
          ? breaking.length
            ? 'Only log a slip if it happens.'
            : 'Start with one small change.'
          : done === habits.length
            ? 'All goals met for today'
            : `${done} of ${habits.length} goals met`
      }
      actions={
        <IconButton
          icon={Plus}
          tone="primary"
          label="New habit"
          onPress={create}
        />
      }
    >
      {loading ? (
        <Docket>
          <DocketHeader label="Today" />
          <RowsSkeleton rows={3} />
        </Docket>
      ) : allHabits.length === 0 ? (
        <EmptyState
          icon={Flame}
          title="No habits yet"
          body="Pick one small thing to do every day or every week, or one you want to stop doing."
          action={<Button label="Add a habit" onPress={create} />}
        />
      ) : (
        <>
          <Segmented
            value$={view$}
            options={[
              { value: 'check', label: 'Check-ins' },
              { value: 'progress', label: 'Progress' },
            ]}
          />
          {view === 'progress' ? (
            <Progress habits={allHabits} now={now} today={today} />
          ) : (
            <>
              {habits.length > 0 && (
                <Docket>
                  <DocketHeader label="Building" count={habits.length} />
                  {page.visible.map((habit) => (
                    <HabitRow
                      key={habit._id}
                      habit={habit}
                      today={today}
                      now={now}
                    />
                  ))}
                  <Pager page={page.controls} />
                </Docket>
              )}
              {breaking.length > 0 && (
                <Breaking habits={breaking} today={today} now={now} />
              )}
              <Caption className="text-center">
                Tap a habit for details or hold to remove it.
              </Caption>
            </>
          )}
        </>
      )}
    </Screen>
  )
}

function Progress({
  habits,
  now,
  today,
}: {
  habits: Array<HabitWithStatus>
  now: Date
  today: string
}) {
  const activity = useLocalQuery('getActivityData', {
    startDate: format(subDays(now, 364), 'yyyy-MM-dd'),
    endDate: today,
  })
  const weekCompletions = useLocalQuery('getWeekCompletions', {
    startDate: format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
    endDate: format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
  })
  const totalXP = habits.reduce((sum, h) => sum + h.xp, 0)
  const level = getLevel(totalXP)
  const run = computeRun(activity, today)

  const breaking = habits.filter((h) => h.goal === 'break')
  const count = habits.length - breaking.length
  return (
    <>
      {count > 0 && (
        <Docket className="gap-4 p-5">
          <View className="flex-row items-center gap-2">
            <Flame color="#f97316" size={20} />
            <Text className="font-sans-semibold text-xl text-foreground">
              {run.length}-day streak
            </Text>
          </View>
          <Caption>
            Best in 12 months · {run.longest}{' '}
            {run.longest === 1 ? 'day' : 'days'}
          </Caption>
          <ActivityGrid activity={activity} today={now} />
          <Caption>
            {weekCompletions} {weekCompletions === 1 ? 'check-in' : 'check-ins'}{' '}
            since Monday
          </Caption>
        </Docket>
      )}
      {breaking.length > 0 && (
        <Docket className="gap-3 p-5">
          <Text className="text-lg font-sans-semibold text-foreground">
            Clean days in a row
          </Text>
          {breaking.map((h) => (
            <View key={h._id} className="flex-row items-center gap-2">
              <Text className="flex-1 text-sm text-foreground">{h.title}</Text>
              <Caption>
                {h.currentStreak} now · {h.longestStreak} best
              </Caption>
            </View>
          ))}
        </Docket>
      )}
      <Docket className="gap-3 p-5">
        <Text className="text-lg font-sans-semibold text-foreground">
          Level {level.level} · {level.title}
        </Text>
        <View className="h-2 overflow-hidden rounded-full bg-sunken">
          <View
            className="h-full rounded-full bg-primary"
            style={{ width: `${level.progress}%` }}
          />
        </View>
        <View className="flex-row flex-wrap justify-between gap-2">
          <Caption>{totalXP} XP</Caption>
          <Caption>
            {Math.max(0, level.xpNeeded - level.xpInLevel)} XP to next level
          </Caption>
        </View>
      </Docket>
    </>
  )
}

/** Habits to break: nothing to mark on a good day, a slip logged on a bad one. */
function Breaking({
  habits,
  today,
  now,
}: {
  habits: Array<HabitWithStatus>
  today: string
  now: Date
}) {
  return (
    <Docket>
      <DocketHeader label="Breaking" count={habits.length} />
      {habits.map((habit) => (
        <BreakRow key={habit._id} habit={habit} today={today} now={now} />
      ))}
    </Docket>
  )
}

function BreakRow({
  habit,
  today,
  now,
}: {
  habit: HabitWithStatus
  today: string
  now: Date
}) {
  const theme = useTheme()
  const toggle = useLocalMutation('toggleHabitCompletion')
  const remove = useLocalMutation('deleteHabit')
  const meta = CATEGORY_META[habit.category]
  const categoryColor = theme.categories[habit.category]
  const Icon = meta.icon
  const decaying = isDecaying(habit)
  const started = format(new Date(habit._creationTime), 'yyyy-MM-dd')
  const week = useLocalQuery('getHabitCompletions', {
    habitId: habit._id,
    startDate: format(subDays(now, 6), 'yyyy-MM-dd'),
    endDate: today,
  })
  const logSlip = (date: string) =>
    router.push({ pathname: '/slip', params: { habitId: habit._id, date } })
  const undo = (date: string) =>
    toggle({ habitId: habit._id, date, completed: false }).catch(
      (error: Error) => showToast(error.message, 'error'),
    )

  return (
    <Animated.View entering={FadeIn} layout={LinearTransition.duration(220)}>
      <Pressable
        onPress={() =>
          router.push({ pathname: '/habit/[id]', params: { id: habit._id } })
        }
        accessibilityHint="Opens the habit"
        onLongPress={() =>
          showDialog(`Remove ${habit.title}?`, 'Its slips are deleted too.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Remove',
              style: 'destructive',
              onPress: () => void remove({ habitId: habit._id }),
            },
          ])
        }
        className="gap-3 border-t border-hairline px-4 py-4"
      >
        <View className="flex-row items-center gap-3">
          <View className="min-w-0 flex-1">
            <Text
              numberOfLines={1}
              className="text-[16px] font-sans-semibold text-foreground"
            >
              {habit.title}
            </Text>
            <View className="mt-0.5 flex-row items-center gap-1">
              <Icon size={11} color={categoryColor} />
              <Caption className="text-[11px]">
                {meta.label} · breaking · {habit.xp} XP
              </Caption>
            </View>
          </View>
          <Pressable
            hitSlop={8}
            onPress={() =>
              router.push({
                pathname: '/reminder',
                params: { kind: 'habit', id: habit._id },
              })
            }
            accessibilityLabel={
              habit.reminderTime
                ? `Check-in at ${habit.reminderTime}. Change reminder`
                : 'Add an evening check-in'
            }
            className="flex-row items-center gap-1 rounded-full px-1.5 py-1 active:bg-muted"
          >
            {habit.reminderTime ? (
              <>
                <BellRing size={14} color={theme.primary} />
                <Caption className="text-[10px] text-primary">
                  {habit.reminderTime}
                </Caption>
              </>
            ) : (
              <Bell size={15} color={theme.mutedForeground} />
            )}
          </Pressable>
          <Text
            className="font-sans-semibold text-[13px]"
            style={{ color: decaying ? theme.destructive : theme.foreground }}
          >
            {decaying
              ? `−${habit.missedStreak}d`
              : `${habit.currentStreak}d clean`}
          </Text>
        </View>
        {/* The last seven days: clean filled, slips in red, today in play.
            Tap an open day to log a slip on it, a red one to take it back. */}
        <View className="flex-row gap-1.5">
          {Array.from({ length: 7 }, (_, i) => {
            const day = subDays(now, 6 - i)
            const key = format(day, 'yyyy-MM-dd')
            const slipped = week.includes(key)
            const clean = !slipped && key < today && key >= started
            return (
              <Pressable
                key={key}
                onPress={() => (slipped ? undo(key) : logSlip(key))}
                accessibilityLabel={`${format(day, 'EEEE')}: ${slipped ? 'slipped. Tap to take it back' : clean ? 'clean' : 'open'}`}
                className="min-h-11 flex-1 items-center gap-1.5"
              >
                <View
                  className="h-7 w-full items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: slipped
                      ? theme.destructive
                      : clean
                        ? theme.success
                        : theme.sunken,
                  }}
                >
                  {slipped ? (
                    <X size={15} color={theme.card} />
                  ) : clean ? (
                    <Check size={15} color={theme.card} />
                  ) : null}
                </View>
                <Caption
                  className={cn(
                    'text-[11px]',
                    key === today && 'text-foreground',
                  )}
                >
                  {format(day, 'EEEEE')}
                </Caption>
              </Pressable>
            )
          })}
        </View>
        {habit.completedToday ? (
          <Button
            label="Slipped today · undo"
            variant="outline"
            size="sm"
            onPress={() => void undo(today)}
          />
        ) : (
          <Button
            label="Log a slip"
            variant="outline"
            size="sm"
            onPress={() => logSlip(today)}
          />
        )}
      </Pressable>
    </Animated.View>
  )
}

/** The last few months, one square per day, darker with more marks. */
function ActivityGrid({
  activity,
  today,
}: {
  activity: Record<string, number>
  today: Date
}) {
  const theme = useTheme()
  const end = endOfWeek(today, { weekStartsOn: 1 })
  const columns = Array.from({ length: WEEKS_SHOWN }, (_, w) =>
    Array.from({ length: 7 }, (_, d) =>
      subDays(end, (WEEKS_SHOWN - 1 - w) * 7 + (6 - d)),
    ),
  )
  const max = Math.max(1, ...Object.values(activity))
  return (
    <View className="flex-row gap-1">
      {columns.map((days, i) => (
        <View key={i} className="flex-1 gap-1">
          {days.map((day) => {
            const count = activity[format(day, 'yyyy-MM-dd')] ?? 0
            const future = day > today
            return (
              <View
                key={day.toISOString()}
                className="aspect-square w-full rounded-[3px]"
                style={{
                  backgroundColor: future
                    ? 'transparent'
                    : count === 0
                      ? theme.sunken
                      : theme.primary,
                  opacity: count === 0 ? 1 : 0.35 + 0.65 * (count / max),
                }}
              />
            )
          })}
        </View>
      ))}
    </View>
  )
}

function HabitRow({
  habit,
  today,
  now,
}: {
  habit: HabitWithStatus & { checkedInThisWeek: boolean }
  today: string
  now: Date
}) {
  const theme = useTheme()
  const toggle = useLocalMutation('toggleHabitCompletion')
  const remove = useLocalMutation('deleteHabit')
  const setFocus = useLocalMutation('setHabitFocus')
  const meta = CATEGORY_META[habit.category]
  const categoryColor = theme.categories[habit.category]
  const Icon = meta.icon
  const decaying = isDecaying(habit)
  const unit = habit.frequency === 'weekly' ? 'w' : 'd'
  const week = useLocalQuery('getHabitCompletions', {
    habitId: habit._id,
    startDate: format(subDays(now, 6), 'yyyy-MM-dd'),
    endDate: today,
  })
  const mark = (date: string, completed: boolean) =>
    toggle({ habitId: habit._id, date, completed }).catch((error: Error) =>
      showToast(error.message, 'error'),
    )

  return (
    <Animated.View entering={FadeIn} layout={LinearTransition.duration(220)}>
      <Pressable
        onPress={() =>
          router.push({ pathname: '/habit/[id]', params: { id: habit._id } })
        }
        accessibilityHint="Opens the habit"
        onLongPress={() =>
          showDialog(`Remove ${habit.title}?`, 'Its history is deleted too.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Remove',
              style: 'destructive',
              onPress: () => void remove({ habitId: habit._id }),
            },
          ])
        }
        className="gap-3 border-t border-hairline px-4 py-4"
      >
        <View className="flex-row items-center gap-3">
          <Checkbox
            checked={habit.completedToday}
            label={`${habit.completedToday ? 'Unmark' : 'Mark'} ${habit.title} for today`}
            onChange={(checked) => mark(today, checked)}
            color={categoryColor}
          />
          <View className="min-w-0 flex-1">
            <Text
              numberOfLines={1}
              className="text-[16px] font-sans-semibold text-foreground"
            >
              {habit.title}
            </Text>
            <View className="mt-0.5 flex-row items-center gap-1">
              <Icon size={11} color={categoryColor} />
              <Caption className="text-[11px]">
                {meta.label} ·{' '}
                {habit.frequency === 'weekly' && habit.checkedInThisWeek
                  ? 'Met this week'
                  : habit.frequency}
              </Caption>
            </View>
          </View>
          <Pressable
            hitSlop={8}
            onPress={() =>
              Promise.resolve()
                .then(() =>
                  setFocus({ habitId: habit._id, focus: !habit.focus }),
                )
                .catch((error: Error) => showToast(error.message, 'error'))
            }
            accessibilityRole="switch"
            accessibilityState={{ checked: !!habit.focus }}
            accessibilityLabel="In focus for the daily plan"
            className="rounded-full px-1.5 py-1 active:bg-muted"
          >
            <Target
              size={15}
              color={habit.focus ? theme.success : theme.mutedForeground}
            />
          </Pressable>
          <Pressable
            hitSlop={8}
            onPress={() =>
              router.push({
                pathname: '/reminder',
                params: { kind: 'habit', id: habit._id },
              })
            }
            accessibilityLabel={
              habit.reminderTime
                ? `Reminder at ${habit.reminderTime}. Change reminder`
                : 'Add a reminder'
            }
            className="flex-row items-center gap-1 rounded-full px-1.5 py-1 active:bg-muted"
          >
            {habit.reminderTime ? (
              <>
                <BellRing size={14} color={theme.primary} />
                <Caption className="text-[10px] text-primary">
                  {habit.reminderTime}
                </Caption>
              </>
            ) : (
              <Bell size={15} color={theme.mutedForeground} />
            )}
          </Pressable>
          {/* A live run counts up in ink; a spent grace counts down in red. */}
          <Text
            className="font-sans-semibold text-[13px]"
            style={{ color: decaying ? theme.destructive : theme.foreground }}
          >
            {decaying
              ? `−${habit.missedStreak}${unit}`
              : habit.currentStreak > 0
                ? `${habit.currentStreak}d`
                : ''}
          </Text>
        </View>
        {/* The last seven days; tap a slot to mark or unmark it. */}
        <View className="flex-row gap-1.5 pl-9">
          {Array.from({ length: 7 }, (_, i) => {
            const day = subDays(now, 6 - i)
            const key = format(day, 'yyyy-MM-dd')
            const marked = week.includes(key)
            return (
              <Pressable
                key={key}
                onPress={() => mark(key, !marked)}
                accessibilityLabel={`${format(day, 'EEEE')}: ${marked ? 'marked' : 'not marked'}`}
                className="min-h-11 flex-1 items-center gap-1.5"
              >
                <View
                  className="h-7 w-full items-center justify-center rounded-lg"
                  style={{
                    backgroundColor: marked ? theme.success : theme.sunken,
                  }}
                >
                  {marked && <Check size={15} color={theme.card} />}
                </View>
                <Caption
                  className={cn(
                    'text-[11px]',
                    key === today && 'text-foreground',
                  )}
                >
                  {format(day, 'EEEEE')}
                </Caption>
              </Pressable>
            )
          })}
        </View>
      </Pressable>
    </Animated.View>
  )
}
