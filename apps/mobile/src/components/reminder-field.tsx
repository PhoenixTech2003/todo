import { addHours, format, parse, startOfHour } from 'date-fns'
import { Bell, CalendarDays, Clock } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useValue } from '@legendapp/state/react'
import {
  reminderOffsets,
  resolveReminder,
} from '../../convex/notifications/reminderTimes'
import type { ReminderChoice } from '../../convex/notifications/reminderTimes'
import type { Observable } from '@legendapp/state'
import type { Due } from '@/components/date-fields'
import { Picker } from '@/components/date-fields'
import { Text } from '@/components/typography'
import { Caption } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { useReplica } from '@/state/provider'

/** One choice in a row of reminder options. */
export function Chip({
  label,
  active,
  onPress,
}: {
  label: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={cn(
        'min-h-11 justify-center rounded-xl border px-4 py-2',
        active ? 'border-primary bg-primary' : 'border-control-border bg-card',
      )}
    >
      <Text
        className={cn(
          'text-[13px] font-sans-medium',
          active ? 'text-primary-foreground' : 'text-foreground',
        )}
      >
        {label}
      </Text>
    </Pressable>
  )
}

/**
 * A push reminder for the entry being written. Relative choices follow the
 * due date as it changes in the same form; "Pick a time" fixes a moment.
 * Saved with `resolveReminder` when the form is submitted.
 */
export function ReminderField({
  reminder$,
  due,
}: {
  reminder$: Observable<ReminderChoice | null>
  due: Due
}) {
  const theme = useTheme()
  const reminder = useValue(reminder$)
  const now = useValue(useReplica().clock$)
  const offsets = due.date ? reminderOffsets(due.time || null) : []
  const at = resolveReminder(reminder, due.date || null, due.time || null)
  const fixed = reminder && 'at' in reminder ? new Date(reminder.at) : null
  const pick = (date: Date) => reminder$.set({ at: date.getTime() })

  return (
    <View className="gap-3">
      <Caption className="uppercase tracking-widest">Remind me</Caption>
      <View className="flex-row flex-wrap gap-2">
        <Chip
          label="Off"
          active={!reminder}
          onPress={() => reminder$.set(null)}
        />
        {offsets.map(({ label, offset }) => (
          <Chip
            key={offset}
            label={label}
            active={
              !!reminder && 'offset' in reminder && reminder.offset === offset
            }
            onPress={() => reminder$.set({ offset })}
          />
        ))}
        <Chip
          label="Pick a time"
          active={!!fixed}
          onPress={() =>
            reminder$.set({
              at: at ?? addHours(startOfHour(now), 1).getTime(),
            })
          }
        />
      </View>
      {fixed && (
        <View className="flex-row flex-wrap items-center gap-3">
          <Picker
            mode="date"
            value={fixed}
            onPick={(date) =>
              pick(
                parse(
                  `${format(date, 'yyyy-MM-dd')} ${format(fixed, 'HH:mm')}`,
                  'yyyy-MM-dd HH:mm',
                  new Date(),
                ),
              )
            }
          >
            <CalendarDays size={15} color={theme.mutedForeground} />
            <Text className="font-sans-medium text-[13px] text-foreground">
              {format(fixed, 'EEE d MMM yyyy')}
            </Text>
          </Picker>
          <Picker
            mode="time"
            value={fixed}
            onPick={(date) =>
              pick(
                parse(
                  `${format(fixed, 'yyyy-MM-dd')} ${format(date, 'HH:mm')}`,
                  'yyyy-MM-dd HH:mm',
                  new Date(),
                ),
              )
            }
          >
            <Clock size={15} color={theme.mutedForeground} />
            <Text className="font-sans-medium text-[13px] text-foreground">
              {format(fixed, 'HH:mm')}
            </Text>
          </Picker>
        </View>
      )}
      {at ? (
        <View className="flex-row items-center gap-2">
          <Bell
            size={14}
            color={at > now ? theme.primary : theme.destructive}
          />
          <Caption className={at > now ? undefined : 'text-destructive'}>
            {at > now
              ? `Push notification ${format(at, "EEE d MMM 'at' HH:mm")}`
              : 'That moment has passed — pick a later one.'}
          </Caption>
        </View>
      ) : !due.date && !fixed ? (
        <Caption>Add a due date for reminders relative to it.</Caption>
      ) : null}
    </View>
  )
}
