import { Text } from '@/components/typography'
import { format, parse } from 'date-fns'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { BellOff, Clock } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import {
  describeHabitReminder,
  describeTodoReminder,
  todoReminderPresets,
} from '../../convex/notifications/reminderTimes'
import { DueFields, Picker } from '@/components/date-fields'
import { Chip } from '@/components/reminder-field'
import type { Due } from '@/components/date-fields'
import { Button, Caption, SheetBody, SheetTitle } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import { showToast } from '@/state/ui'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** Sets the push reminder for a todo, a subtask or a habit. */
export default function ReminderSheet() {
  const { kind, id } = useLocalSearchParams<{
    kind: 'todo' | 'subtask' | 'habit'
    id: string
  }>()
  if (kind === 'habit') return <HabitReminder habitId={id} />
  if (kind === 'subtask') return <SubTaskReminder subTaskId={id} />
  return <TodoReminder todoId={id} />
}

const done = (message: string) => {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  router.back()
  showToast(message)
}
const fail = (error: Error) => showToast(error.message, 'error')

function TodoReminder({ todoId }: { todoId: string }) {
  const todo = useLocalQuery('getTodo', { todoId })
  const setReminder = useLocalMutation('setTodoReminder')
  if (!todo) return null
  return (
    <EntryReminder
      entry={todo}
      onSet={(reminderAt) => setReminder({ todoId, reminderAt })}
    />
  )
}

function SubTaskReminder({ subTaskId }: { subTaskId: string }) {
  const subTask = useLocalQuery('getSubTask', { subTaskId })
  const setReminder = useLocalMutation('setSubTaskReminder')
  if (!subTask) return null
  return (
    <EntryReminder
      entry={subTask}
      onSet={(reminderAt) => setReminder({ subTaskId, reminderAt })}
    />
  )
}

/** A one-off reminder for a todo or a subtask. */
function EntryReminder({
  entry,
  onSet,
}: {
  entry: {
    title: string
    reminderAt?: number
    dueDate?: string
    dueTime?: string
  }
  onSet: (reminderAt: number | null) => Promise<unknown>
}) {
  const theme = useTheme()
  const now = useValue(useReplica().clock$)
  const current = entry.reminderAt
  const custom$ = useObservable<Due>({
    date: current
      ? format(current, 'yyyy-MM-dd')
      : (entry.dueDate ?? format(new Date(), 'yyyy-MM-dd')),
    time: current ? format(current, 'HH:mm') : '09:00',
  })
  const custom = useValue(custom$)

  const set = (at: number | null) =>
    onSet(at)
      .then(() =>
        done(
          at ? `Reminder set for ${describeTodoReminder(at)}` : 'Reminder off',
        ),
      )
      .catch(fail)
  const customAt = custom.date
    ? parse(
        `${custom.date} ${custom.time || '09:00'}`,
        'yyyy-MM-dd HH:mm',
        new Date(),
      ).getTime()
    : null

  return (
    <SheetBody>
      <SheetTitle
        eyebrow="Reminder"
        title="Remind me"
        subtitle={`${entry.title} — ${current ? describeTodoReminder(current) : 'no reminder'}`}
      />
      {todoReminderPresets(entry.dueDate, entry.dueTime, now).map((preset) => (
        <Pressable
          key={preset.label}
          onPress={() => set(preset.at)}
          className={cn(
            'flex-row items-center gap-3 min-h-14 rounded-2xl border bg-card px-4 py-4 active:bg-muted',
            preset.at === current ? 'border-primary' : 'border-hairline',
          )}
        >
          <Clock
            size={16}
            color={
              preset.at === current ? theme.primary : theme.mutedForeground
            }
          />
          <Text className="flex-1 text-[15px] text-foreground">
            {preset.label}
          </Text>
          <Caption>{format(preset.at, 'EEE HH:mm')}</Caption>
        </Pressable>
      ))}
      <DueFields due$={custom$} label="Or pick a moment" />
      <Button
        label={
          customAt
            ? `Remind me ${describeTodoReminder(customAt)}`
            : 'Pick a date'
        }
        disabled={!customAt || customAt <= now}
        onPress={() => customAt && set(customAt)}
      />
      {current ? (
        <Button
          label="Turn off reminder"
          icon={BellOff}
          variant="ghost"
          onPress={() => set(null)}
        />
      ) : null}
      <Caption className="text-center">
        Reminders arrive as push notifications on this phone.
      </Caption>
    </SheetBody>
  )
}

function HabitReminder({ habitId }: { habitId: string }) {
  const today = format(new Date(), 'yyyy-MM-dd')
  const habit = useLocalQuery('getHabitsWithStatus', { today }).find(
    (h) => h._id === habitId,
  )
  const setReminder = useLocalMutation('setHabitReminder')
  const form$ = useObservable({
    enabled: !!habit?.reminderTime,
    time: habit?.reminderTime ?? '19:00',
    days: habit?.reminderDays ?? ([] as Array<number>),
  })
  const enabled = useValue(form$.enabled)
  const time = useValue(form$.time)
  const days = useValue(form$.days)
  if (!habit) return null

  const save = (reminderTime: string | null) =>
    setReminder({
      habitId,
      reminderTime,
      reminderDays: days.length ? days : null,
    })
      .then(() =>
        done(
          reminderTime
            ? describeHabitReminder(reminderTime, days)
            : 'Reminder off',
        ),
      )
      .catch(fail)

  return (
    <SheetBody>
      <SheetTitle
        eyebrow="Reminder"
        title="Remind me"
        subtitle={`${habit.title} — ${describeHabitReminder(habit.reminderTime, habit.reminderDays)}`}
      />
      <View className="flex-row gap-2">
        <Chip
          label="Off"
          active={!enabled}
          onPress={() => form$.enabled.set(false)}
        />
        <Chip
          label="On"
          active={enabled}
          onPress={() => form$.enabled.set(true)}
        />
      </View>
      {enabled && (
        <>
          <View className="gap-3">
            <Caption className="uppercase tracking-widest">Time</Caption>
            <View className="flex-row">
              <Picker
                mode="time"
                value={parse(time, 'HH:mm', new Date())}
                onPick={(date) => form$.time.set(format(date, 'HH:mm'))}
              >
                <Text className="font-sans-medium text-[15px] text-foreground">
                  {time}
                </Text>
              </Picker>
            </View>
          </View>
          <View className="gap-3">
            <Caption className="uppercase tracking-widest">
              Days (none = every day)
            </Caption>
            <View className="flex-row justify-between">
              {WEEKDAYS.map((label, day) => {
                const on = days.includes(day)
                return (
                  <Pressable
                    key={day}
                    onPress={() => {
                      void Haptics.selectionAsync()
                      form$.days.set(
                        on ? days.filter((d) => d !== day) : [...days, day],
                      )
                    }}
                    accessibilityLabel={`${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day]}${on ? ', on' : ''}`}
                    className={cn(
                      'min-h-11 flex-1 mx-0.5 items-center justify-center rounded-xl border',
                      on
                        ? 'border-primary bg-primary'
                        : 'border-control-border bg-card',
                    )}
                  >
                    <Text
                      className={cn(
                        'font-sans-semibold',
                        on ? 'text-primary-foreground' : 'text-foreground',
                      )}
                    >
                      {label}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
          <Caption>
            {describeHabitReminder(time, days)}.{' '}
            {habit.frequency === 'weekly'
              ? 'Skipped once it is marked this week.'
              : 'Skipped on days it is already marked.'}
          </Caption>
        </>
      )}
      <Button
        label={enabled ? 'Save reminder' : 'Save — no reminder'}
        onPress={() => save(enabled ? time : null)}
      />
      <Caption className="text-center">
        Reminders arrive as push notifications on this phone.
      </Caption>
    </SheetBody>
  )
}
