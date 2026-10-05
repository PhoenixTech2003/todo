import { addHours, format, parse, startOfHour } from 'date-fns'
import { Bell, CalendarDays, Clock, X } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useValue } from '@legendapp/state/react'
import {
  MAX_REMINDERS,
  reminderOffsets,
  resolveReminders,
} from '@todo/backend/convex/notifications/reminderTimes'
import type { ReminderChoice } from '@todo/backend/convex/notifications/reminderTimes'
import type { Observable } from '@legendapp/state'
import type { Due } from '@/components/date-fields'
import { Picker } from '@/components/date-fields'
import { Text } from '@/components/typography'
import { Caption, Choice } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useReplica } from '@/state/provider'

/** One choice in a row of reminder options. */
export const Chip = Choice

/** A date with the time of day taken from another. */
function withTime(date: Date, time: Date) {
  return parse(
    `${format(date, 'yyyy-MM-dd')} ${format(time, 'HH:mm')}`,
    'yyyy-MM-dd HH:mm',
    new Date(),
  )
}

/**
 * Push reminders for the entry being written, as many as wanted. Relative
 * choices toggle on and off and follow the due date as it changes in the same
 * form; "Add a time" fixes a moment. Saved with `resolveReminders` when the
 * form is submitted.
 */
export function ReminderField({
  reminders$,
  due,
}: {
  reminders$: Observable<Array<ReminderChoice>>
  due: Due
}) {
  const theme = useTheme()
  const reminders = useValue(reminders$)
  const now = useValue(useReplica().clock$)
  const date = due.date || null
  const time = due.time || null
  const offsets = date ? reminderOffsets(time) : []
  const moments = resolveReminders(reminders, date, time)
  const full = reminders.length >= MAX_REMINDERS
  // Always set a new array: the React Compiler skips renders for a list
  // changed in place.
  const set = (list: Array<ReminderChoice>) => reminders$.set(list)
  const toggle = (offset: number) =>
    set(
      reminders.some((r) => 'offset' in r && r.offset === offset)
        ? reminders.filter((r) => !('offset' in r && r.offset === offset))
        : [...reminders, { offset }],
    )
  const replace = (index: number, at: Date) =>
    set(reminders.map((r, i) => (i === index ? { at: at.getTime() } : r)))

  return (
    <View className="gap-3">
      <Caption className="uppercase tracking-widest">Remind me</Caption>
      <View className="flex-row flex-wrap gap-2">
        <Chip label="Off" active={!reminders.length} onPress={() => set([])} />
        {offsets.map(({ label, offset }) => {
          const active = reminders.some(
            (r) => 'offset' in r && r.offset === offset,
          )
          return (
            <Chip
              key={offset}
              label={label}
              active={active}
              onPress={() => (active || !full) && toggle(offset)}
            />
          )
        })}
        <Chip
          label="Add a time"
          active={false}
          onPress={() =>
            !full &&
            set([
              ...reminders,
              // An hour after the last reminder, or at the next full hour.
              {
                at: moments.length
                  ? moments[moments.length - 1] + 3_600_000
                  : addHours(startOfHour(now), 1).getTime(),
              },
            ])
          }
        />
      </View>
      {reminders.map((reminder, index) => {
        if (!('at' in reminder)) return null
        const fixed = new Date(reminder.at)
        return (
          <View key={index} className="flex-row flex-wrap items-center gap-3">
            <Picker
              mode="date"
              value={fixed}
              onPick={(picked) => replace(index, withTime(picked, fixed))}
            >
              <CalendarDays size={15} color={theme.mutedForeground} />
              <Text className="font-sans-medium text-[13px] text-foreground">
                {format(fixed, 'EEE d MMM yyyy')}
              </Text>
            </Picker>
            <Picker
              mode="time"
              value={fixed}
              onPick={(picked) => replace(index, withTime(fixed, picked))}
            >
              <Clock size={15} color={theme.mutedForeground} />
              <Text className="font-sans-medium text-[13px] text-foreground">
                {format(fixed, 'HH:mm')}
              </Text>
            </Picker>
            <Pressable
              hitSlop={8}
              onPress={() => set(reminders.filter((_, i) => i !== index))}
              accessibilityLabel={`Remove the reminder at ${format(fixed, "EEE d MMM 'at' HH:mm")}`}
            >
              <X size={16} color={theme.mutedForeground} />
            </Pressable>
          </View>
        )
      })}
      {moments.map((at) => (
        <View key={at} className="flex-row items-center gap-2">
          <Bell
            size={14}
            color={at > now ? theme.primary : theme.destructive}
          />
          <Caption className={at > now ? undefined : 'text-destructive'}>
            {at > now
              ? `Push notification ${format(at, "EEE d MMM 'at' HH:mm")}`
              : `${format(at, "EEE d MMM 'at' HH:mm")} has passed — pick a later one.`}
          </Caption>
        </View>
      ))}
      {!date && (!reminders.length || reminders.some((r) => 'offset' in r)) ? (
        <Caption>Add a due date for reminders relative to it.</Caption>
      ) : null}
    </View>
  )
}
