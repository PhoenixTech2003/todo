import { Text } from '@/components/typography'
import { format, parse } from 'date-fns'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { Bell, BellOff, Check, Clock, Plus, X } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import {
  MAX_REMINDERS,
  describeHabitReminder,
  describeReminders,
  describeTodoReminder,
  remindersOf,
  todoReminderPresets,
} from '@todo/backend/convex/notifications/reminderTimes'
import { DueFields, Picker } from '@/components/date-fields'
import { Chip } from '@/components/reminder-field'
import type { Due } from '@/components/date-fields'
import { Button, Caption, Choice, SheetBody, SheetTitle } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import { showToast } from '@/state/ui'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** Sets the push reminders for a todo, a subtask or a habit. */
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
  const setReminders = useLocalMutation('setTodoReminders')
  if (!todo) return null
  return (
    <EntryReminders
      entry={todo}
      onSet={(reminders) => setReminders({ todoId, reminders })}
    />
  )
}

function SubTaskReminder({ subTaskId }: { subTaskId: string }) {
  const subTask = useLocalQuery('getSubTask', { subTaskId })
  const setReminders = useLocalMutation('setSubTaskReminders')
  if (!subTask) return null
  return (
    <EntryReminders
      entry={subTask}
      onSet={(reminders) => setReminders({ subTaskId, reminders })}
    />
  )
}

/** One-off reminders for a todo or a subtask, as many as wanted. */
function EntryReminders({
  entry,
  onSet,
}: {
  entry: {
    title: string
    reminders?: Array<number>
    reminderAt?: number
    dueDate?: string
    dueTime?: string
  }
  onSet: (reminders: Array<number>) => Promise<unknown>
}) {
  const theme = useTheme()
  const now = useValue(useReplica().clock$)
  const current = remindersOf(entry)
  const full = current.length >= MAX_REMINDERS
  const custom$ = useObservable<Due>({
    date: entry.dueDate ?? format(new Date(), 'yyyy-MM-dd'),
    time: '09:00',
  })
  const custom = useValue(custom$)

  const set = (reminders: Array<number>) => {
    void Haptics.selectionAsync()
    onSet(reminders).catch(fail)
  }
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
        eyebrow="Reminders"
        title="Remind me"
        subtitle={`${entry.title} — ${current.length ? describeReminders(current, now) : 'no reminders'}`}
      />
      {current.map((at) => (
        <View
          key={at}
          className="flex-row items-center gap-3 min-h-14 rounded-2xl border border-primary bg-card px-4 py-3"
        >
          <Bell
            size={16}
            color={at > now ? theme.primary : theme.mutedForeground}
          />
          <Text
            className={cn(
              'flex-1 text-[15px]',
              at > now ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {describeTodoReminder(at)}
            {at > now ? '' : ' · sent'}
          </Text>
          <Pressable
            hitSlop={8}
            onPress={() => set(current.filter((other) => other !== at))}
            accessibilityLabel={`Remove the reminder for ${describeTodoReminder(at)}`}
          >
            <X size={18} color={theme.mutedForeground} />
          </Pressable>
        </View>
      ))}
      {todoReminderPresets(entry.dueDate, entry.dueTime, now).map((preset) => {
        const on = current.includes(preset.at)
        return (
          <Pressable
            key={preset.label}
            disabled={!on && full}
            onPress={() =>
              set(
                on
                  ? current.filter((at) => at !== preset.at)
                  : [...current, preset.at],
              )
            }
            accessibilityState={{ selected: on }}
            className={cn(
              'flex-row items-center gap-3 min-h-14 rounded-2xl border bg-card px-4 py-4 active:bg-muted',
              on ? 'border-primary' : 'border-hairline',
            )}
          >
            {on ? (
              <Check size={16} color={theme.primary} />
            ) : (
              <Clock size={16} color={theme.mutedForeground} />
            )}
            <Text className="flex-1 text-[15px] text-foreground">
              {preset.label}
            </Text>
            <Caption>{format(preset.at, 'EEE HH:mm')}</Caption>
          </Pressable>
        )
      })}
      <DueFields due$={custom$} label="Or add a moment" />
      <Button
        label={
          customAt ? `Add ${describeTodoReminder(customAt)}` : 'Pick a date'
        }
        icon={Plus}
        disabled={
          !customAt || customAt <= now || full || current.includes(customAt)
        }
        onPress={() => customAt && set([...current, customAt])}
      />
      {current.length ? (
        <Button
          label="Turn off all reminders"
          icon={BellOff}
          variant="ghost"
          onPress={() => set([])}
        />
      ) : null}
      <Button label="Done" variant="ghost" onPress={() => router.back()} />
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
                  <Choice
                    key={day}
                    label={label}
                    active={on}
                    className="mx-0.5 flex-1 px-0"
                    onPress={() => {
                      void Haptics.selectionAsync()
                      form$.days.set(
                        on ? days.filter((d) => d !== day) : [...days, day],
                      )
                    }}
                    accessibilityLabel={`${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day]}${on ? ', on' : ''}`}
                  />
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
