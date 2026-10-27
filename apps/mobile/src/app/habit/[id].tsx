import { Text } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import { differenceInCalendarDays, endOfWeek, format, subDays } from 'date-fns'
import { BellRing, ChevronRight, Target, Trash2 } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useValue } from '@legendapp/state/react'
import {
  DECAY_GRACE_UNITS,
  XP_PER_COMPLETION,
  isDecaying,
} from '@todo/backend/convex/habits/xp'
import type { ReactNode } from 'react'
import { CATEGORY_META } from '@/components/habits/habit-helpers'
import {
  Button,
  Caption,
  Docket,
  DocketEmpty,
  DocketHeader,
  SheetBody,
} from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import { showDialog, showToast } from '@/state/ui'
import type { HabitWithStatus } from '@/types/global'

const WEEKS_SHOWN = 12

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="flex-row items-baseline gap-3 border-b border-hairline py-4">
      <Caption className="w-24 uppercase tracking-widest">{label}</Caption>
      <View className="flex-1 items-end">{children}</View>
    </View>
  )
}

/** A habit's own page, like a todo's: its run, its figures, its history. */
export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const today = format(new Date(useValue(useReplica().clock$)), 'yyyy-MM-dd')
  const habit = useLocalQuery('getHabitsWithStatus', { today }).find(
    (h) => h._id === id,
  )
  if (!habit)
    return (
      <SheetBody>
        <Text className="text-lg font-sans-semibold text-foreground">
          This habit is gone
        </Text>
        <Text className="text-sm text-muted-foreground">
          It may have been removed on another device.
        </Text>
      </SheetBody>
    )
  return <LoadedHabit habit={habit} today={today} />
}

function LoadedHabit({
  habit,
  today,
}: {
  habit: HabitWithStatus
  today: string
}) {
  const theme = useTheme()
  const remove = useLocalMutation('deleteHabit')
  const setFocus = useLocalMutation('setHabitFocus')
  const breaking = habit.goal === 'break'
  const meta = CATEGORY_META[habit.category]
  const Icon = meta.icon
  const categoryColor = theme.categories[habit.category]
  const started = format(new Date(habit._creationTime), 'yyyy-MM-dd')
  const now = new Date(`${today}T12:00:00`)
  const marks = useLocalQuery('getHabitCompletions', {
    habitId: habit._id,
    startDate: format(subDays(now, WEEKS_SHOWN * 7), 'yyyy-MM-dd'),
    endDate: today,
  })
  // Every slip it has, not just the weeks on the grid.
  const slips = useLocalQuery('getSlips', {
    habitId: habit._id,
    startDate: '',
    endDate: today,
  })

  const daysActive = Math.max(
    1,
    Math.floor((now.getTime() - habit._creationTime) / (24 * 60 * 60_000)),
  )
  const closedDays = differenceInCalendarDays(
    now,
    new Date(habit._creationTime),
  )
  const expected =
    habit.frequency === 'weekly' ? Math.ceil(daysActive / 7) : daysActive
  // A habit to break earns its XP one clean closed day at a time.
  const rate = breaking
    ? closedDays > 0
      ? Math.round((habit.earnedXp / XP_PER_COMPLETION / closedDays) * 100)
      : 100
    : Math.min(100, Math.round((habit.totalCompletions / expected) * 100))
  const unit = habit.frequency === 'weekly' ? 'week' : 'day'

  const confirmRemove = () =>
    showDialog(
      `Remove ${habit.title}?`,
      breaking ? 'Its slips are deleted too.' : 'Its history is deleted too.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void remove({ habitId: habit._id })
            router.back()
          },
        },
      ],
    )

  return (
    <SheetBody>
      <View className="gap-1.5">
        <Text className="text-[28px] font-sans-semibold leading-9 tracking-tight text-foreground">
          {habit.title}
        </Text>
        <View className="flex-row items-center gap-1">
          <Icon size={12} color={categoryColor} />
          <Caption>
            {meta.label} · {breaking ? 'breaking' : habit.frequency} ·{' '}
            {daysActive}d kept
          </Caption>
        </View>
        {!!habit.description && (
          <Text className="mt-1 text-sm leading-5 text-muted-foreground">
            {habit.description}
          </Text>
        )}
      </View>

      <Docket className="gap-1 p-5">
        <Caption className="uppercase tracking-[2px] text-primary">
          {breaking ? 'Days clean' : 'Days in a row'}
        </Caption>
        <View className="flex-row items-baseline justify-between">
          <Text className="text-[48px] font-sans-semibold leading-[60px] tracking-[-1.5px] text-foreground">
            {habit.currentStreak}
          </Text>
          <Caption>longest {habit.longestStreak}</Caption>
        </View>
        <Caption>
          {habit.currentStreak > 0
            ? breaking
              ? 'clean in a row'
              : 'in a row'
            : breaking
              ? habit.completedToday
                ? 'Slipped today. Tomorrow starts a new run.'
                : 'Today counts once it closes without a slip.'
              : 'No run going. Mark it today to start one.'}
        </Caption>
      </Docket>

      <View className="rounded-[24px] border border-hairline bg-card px-5">
        <Figure label={breaking ? 'Slips' : 'Marked'}>
          <Text className="font-sans-semibold text-foreground">
            {habit.totalCompletions}
          </Text>
        </Figure>
        <Figure label={breaking ? 'Clean' : 'Kept'}>
          <Text className="font-sans-semibold text-foreground">{rate}%</Text>
        </Figure>
        <Figure label="XP">
          <Text className="font-sans-semibold text-foreground">
            {habit.xp.toLocaleString()}
          </Text>
          {habit.decayXp > 0 && (
            <Caption style={{ color: theme.destructive }}>
              {habit.earnedXp} earned − {habit.decayXp} drained
            </Caption>
          )}
        </Figure>
        {isDecaying(habit) && (
          <Text className="py-4 text-[13px] leading-5 text-muted-foreground">
            {breaking
              ? `${DECAY_GRACE_UNITS} slip days in a row are forgiven — every one after that costs XP. One clean day stops the slide.`
              : `${DECAY_GRACE_UNITS} missed ${unit}s are forgiven — every ${unit} after that costs XP. Mark it once to stop the slide.`}
          </Text>
        )}
      </View>

      <Docket className="gap-3 p-5">
        <Caption className="uppercase tracking-[2px]">
          Last {WEEKS_SHOWN} weeks
        </Caption>
        <WeeksGrid
          marks={marks}
          today={today}
          started={started}
          breaking={breaking}
          color={categoryColor}
        />
      </Docket>

      {breaking ? (
        <Docket>
          <DocketHeader label="Slips" count={slips.length} tone="late" />
          {slips.length === 0 ? (
            <DocketEmpty>
              No slips yet. Every closed day so far is clean.
            </DocketEmpty>
          ) : (
            slips.map((slip) => (
              <View
                key={slip.date}
                className="flex-row items-start gap-3 border-t border-hairline px-5 py-4"
              >
                <Text
                  className={
                    slip.reason
                      ? 'flex-1 text-sm leading-5 text-foreground'
                      : 'flex-1 text-sm leading-5 text-muted-foreground'
                  }
                >
                  {slip.reason ?? 'No reason given'}
                </Text>
                <View className="items-end">
                  <Caption className="text-foreground">
                    {format(
                      new Date(`${slip.date}T12:00:00`),
                      'EEE d MMM yyyy',
                    )}
                  </Caption>
                  <Caption className="text-[10px]">
                    logged {format(slip.loggedAt, 'd MMM, HH:mm')}
                  </Caption>
                </View>
              </View>
            ))
          )}
        </Docket>
      ) : (
        marks.length > 0 && (
          <Docket>
            <DocketHeader label="Recent marks" count={marks.length} />
            <View className="flex-row flex-wrap gap-x-3 gap-y-1.5 px-5 pb-5">
              {[...marks]
                .sort()
                .reverse()
                .slice(0, 14)
                .map((date) => (
                  <Caption key={date}>
                    {format(new Date(`${date}T12:00:00`), 'd MMM')}
                  </Caption>
                ))}
            </View>
          </Docket>
        )
      )}

      <View className="rounded-[24px] border border-hairline bg-card px-5">
        {!breaking && (
          <Pressable
            onPress={() =>
              Promise.resolve()
                .then(() =>
                  setFocus({ habitId: habit._id, focus: !habit.focus }),
                )
                .catch((error: Error) => showToast(error.message, 'error'))
            }
            accessibilityRole="switch"
            accessibilityState={{ checked: !!habit.focus }}
            className="flex-row items-center gap-3 border-b border-hairline py-4"
          >
            <Target
              size={16}
              color={habit.focus ? theme.success : theme.mutedForeground}
            />
            <View className="flex-1">
              <Text className="text-sm font-sans-semibold text-foreground">
                {habit.focus ? 'In focus' : 'Not in focus'}
              </Text>
              <Caption>
                Up to three focus habits fill the last block of each day’s 3-3-3
                plan.
              </Caption>
            </View>
          </Pressable>
        )}
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/reminder',
              params: { kind: 'habit', id: habit._id },
            })
          }
          className="flex-row items-center gap-3 py-4"
        >
          <BellRing
            size={16}
            color={habit.reminderTime ? theme.primary : theme.mutedForeground}
          />
          <Text className="flex-1 text-sm text-foreground">
            {habit.reminderTime
              ? `${breaking ? 'Check-in' : 'Reminder'} at ${habit.reminderTime}`
              : breaking
                ? 'Add an evening check-in'
                : 'Add a reminder'}
          </Text>
          <ChevronRight size={16} color={theme.mutedForeground} />
        </Pressable>
      </View>

      <Button
        label="Remove habit"
        variant="outline"
        icon={Trash2}
        onPress={confirmRemove}
      />
    </SheetBody>
  )
}

/** One square per day; for a habit to break, slips in red and clean days filled. */
function WeeksGrid({
  marks,
  today,
  started,
  breaking,
  color,
}: {
  marks: Array<string>
  today: string
  started: string
  breaking: boolean
  color: string
}) {
  const theme = useTheme()
  const marked = new Set(marks)
  const end = endOfWeek(new Date(`${today}T12:00:00`), { weekStartsOn: 1 })
  const columns = Array.from({ length: WEEKS_SHOWN }, (_, w) =>
    Array.from({ length: 7 }, (_, d) =>
      format(subDays(end, (WEEKS_SHOWN - 1 - w) * 7 + (6 - d)), 'yyyy-MM-dd'),
    ),
  )
  return (
    <View className="flex-row gap-1">
      {columns.map((days, i) => (
        <View key={i} className="flex-1 gap-1">
          {days.map((day) => {
            const isMarked = marked.has(day)
            const clean = breaking && !isMarked && day < today && day >= started
            return (
              <View
                key={day}
                className="aspect-square w-full rounded-[3px]"
                style={{
                  backgroundColor:
                    day > today
                      ? 'transparent'
                      : breaking && isMarked
                        ? theme.destructive
                        : isMarked || clean
                          ? color
                          : theme.sunken,
                  borderWidth: day === today ? 1 : 0,
                  borderColor: theme.primary,
                }}
              />
            )
          })}
        </View>
      ))}
    </View>
  )
}
