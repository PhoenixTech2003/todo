import { Text } from '@/components/typography'
import { endOfWeek, format, startOfWeek, subDays } from 'date-fns'
import { router } from 'expo-router'
import { Bell, BellRing, Flame, Plus, Target } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated'
import { useValue } from '@legendapp/state/react'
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
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import {
  LoadMore,
  RowsSkeleton,
  useFirstSync,
  usePaged,
} from '@/components/paging'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import { showDialog, showToast } from '@/state/ui'
import type { HabitWithStatus } from '@/types/global'

const WEEKS_SHOWN = 17

export default function Habits() {
  const theme = useTheme()
  const now = new Date(useValue(useReplica().clock$))
  const today = format(now, 'yyyy-MM-dd')
  const allHabits = useLocalQuery('getHabitsWithStatus', { today })
  const habits = allHabits.filter((h) => h.goal !== 'break')
  const breaking = allHabits.filter((h) => h.goal === 'break')
  const loading = useFirstSync()
  const page = usePaged(habits)
  const activity = useLocalQuery('getActivityData', {
    startDate: format(subDays(now, 364), 'yyyy-MM-dd'),
    endDate: today,
  })
  const weekCompletions = useLocalQuery('getWeekCompletions', {
    startDate: format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
    endDate: format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'),
  })
  const doneToday = habits.filter((h) => h.completedToday).length
  const totalXP = allHabits.reduce((sum, h) => sum + h.xp, 0)
  const level = getLevel(totalXP)
  const run = computeRun(activity, today)
  const weeklyRate = habits.length
    ? Math.round((weekCompletions / (habits.length * 7)) * 100)
    : 0
  const create = () => router.push('/habit-new')

  return (
    <Screen
      title="Habits"
      subtitle={
        habits.length === 0
          ? breaking.length
            ? 'Every quiet day counts as a clean one.'
            : 'One mark a day is the whole method.'
          : doneToday === habits.length
            ? 'All marked. The day is closed.'
            : `${habits.length - doneToday} left to mark today`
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
      ) : habits.length === 0 ? (
        <Breaking habits={breaking} today={today} now={now} />
      ) : (
        <>
          {/* The run: consecutive days with at least one mark. */}
          <Docket className="gap-5 p-6">
            <View className="flex-row flex-wrap items-end justify-between gap-x-5 gap-y-2">
              <View className="max-w-full">
                <Caption className="text-primary uppercase tracking-[2px]">
                  Your momentum
                </Caption>
                <View className="flex-row flex-wrap items-baseline gap-x-2">
                  <Text className="text-[64px] font-sans-semibold leading-[80px] tracking-[-2px] text-foreground">
                    {run.length}
                  </Text>
                  <Text className="text-sm leading-6 text-muted-foreground">
                    {run.length === 1 ? 'day' : 'days'}
                  </Text>
                </View>
              </View>
              <View className="items-end gap-1">
                <Caption>longest {run.longest}d</Caption>
                <Caption>this week {weeklyRate}%</Caption>
              </View>
            </View>
            <ActivityGrid activity={activity} today={now} />
            <View className="gap-1.5">
              <View className="flex-row justify-between">
                <Text className="text-[13px] font-sans-semibold text-foreground">
                  Level {level.level} · {level.title}
                </Text>
                <Caption>
                  {level.xpInLevel}/{level.xpNeeded} XP
                </Caption>
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-sunken">
                <View
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${level.progress}%` }}
                />
              </View>
            </View>
          </Docket>

          <Docket>
            <DocketHeader label="Today" count={doneToday} />
            {page.visible.map((habit) => (
              <HabitRow key={habit._id} habit={habit} today={today} now={now} />
            ))}
            <LoadMore remaining={page.remaining} onPress={page.more} />
          </Docket>
          {breaking.length > 0 && (
            <Breaking habits={breaking} today={today} now={now} />
          )}
          <Caption
            className="text-center"
            style={{ color: theme.mutedForeground }}
          >
            Tap a habit for its details; long-press to remove it.
          </Caption>
        </>
      )}
    </Screen>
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
      <DocketHeader
        label="Breaking"
        count={habits.filter((h) => h.completedToday).length}
      />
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
        className="gap-4 border-t border-hairline px-5 py-5"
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
              <Caption className="text-[10px]">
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
                  className="h-6 w-full rounded-lg"
                  style={{
                    backgroundColor: slipped
                      ? theme.destructive
                      : clean
                        ? categoryColor
                        : theme.sunken,
                  }}
                />
                <Caption
                  className={cn(
                    'text-[9px]',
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
  habit: HabitWithStatus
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
        className="gap-4 border-t border-hairline px-5 py-5"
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
              className={cn(
                'text-[16px] font-sans-semibold text-foreground',
                habit.completedToday && 'text-muted-foreground line-through',
              )}
            >
              {habit.title}
            </Text>
            <View className="mt-0.5 flex-row items-center gap-1">
              <Icon size={11} color={categoryColor} />
              <Caption className="text-[10px]">
                {meta.label} · {habit.frequency} · {habit.xp} XP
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
                ? `${habit.currentStreak}${unit}`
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
                  className="h-6 w-full rounded-lg"
                  style={{
                    backgroundColor: marked ? categoryColor : theme.sunken,
                  }}
                />
                <Caption
                  className={cn(
                    'text-[9px]',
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
