import { Text } from '@/components/typography'
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker'
import { addDays, format, parse } from 'date-fns'
import { CalendarDays, Clock, X } from 'lucide-react-native'
import { Platform, Pressable, View } from 'react-native'
import { useValue } from '@legendapp/state/react'
import type { Observable } from '@legendapp/state'
import type { ReactNode } from 'react'
import { Caption } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'

/** Date and time as the replica stores them: `yyyy-MM-dd` and `HH:mm`, or ''. */
export type Due = { date: string; time: string }

const QUICK_DAYS = [
  { label: 'Today', days: 0 },
  { label: 'Tomorrow', days: 1 },
  { label: 'Next week', days: 7 },
]

/** The `dueDate` argument the local actions expect. */
export function dueArgument({ date, time }: Due) {
  if (!date) return undefined
  return time ? `${date}T${time}` : date
}

function asDate({ date, time }: Due) {
  const base = date ? parse(date, 'yyyy-MM-dd', new Date()) : new Date()
  if (!time) return base
  const [h, m] = time.split(':').map(Number)
  base.setHours(h, m, 0, 0)
  return base
}

/** A native date or time picker: inline on iOS, a dialog on Android. */
export function Picker({
  mode,
  value,
  onPick,
  children,
}: {
  mode: 'date' | 'time'
  value: Date
  onPick: (date: Date) => void
  children: ReactNode
}) {
  const theme = useTheme()
  if (Platform.OS === 'ios')
    return (
      <DateTimePicker
        mode={mode}
        display="compact"
        value={value}
        accentColor={theme.primary}
        onChange={(_, date) => date && onPick(date)}
      />
    )
  return (
    <Pressable
      onPress={() =>
        DateTimePickerAndroid.open({
          mode,
          value,
          is24Hour: true,
          onChange: (event, date) => {
            if (event.type === 'set' && date) onPick(date)
          },
        })
      }
      className="min-h-12 flex-row items-center gap-2 rounded-xl border border-control-border bg-card px-3"
    >
      {children}
    </Pressable>
  )
}

/** Due date and optional time, bound to a Legend observable. */
export function DueFields({
  due$,
  label = 'Due',
}: {
  due$: Observable<Due>
  label?: string
}) {
  const theme = useTheme()
  const due = useValue(due$)
  const value = asDate(due)
  return (
    <View className="gap-3">
      <Caption className="uppercase tracking-widest">{label}</Caption>
      <View className="flex-row flex-wrap gap-2">
        {QUICK_DAYS.map((quick) => {
          const date = format(addDays(new Date(), quick.days), 'yyyy-MM-dd')
          const active = due.date === date
          return (
            <Pressable
              key={quick.label}
              onPress={() => due$.date.set(active ? '' : date)}
              className={cn(
                'min-h-11 justify-center rounded-xl border px-4 py-2',
                active
                  ? 'border-primary bg-primary'
                  : 'border-control-border bg-card',
              )}
            >
              <Text
                className={cn(
                  'text-[13px] font-sans-medium',
                  active ? 'text-primary-foreground' : 'text-foreground',
                )}
              >
                {quick.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
      <View className="flex-row flex-wrap items-center gap-3">
        <Picker
          mode="date"
          value={value}
          onPick={(date) => due$.date.set(format(date, 'yyyy-MM-dd'))}
        >
          <CalendarDays size={15} color={theme.mutedForeground} />
          <Text className="font-sans-medium text-[13px] text-foreground">
            {due.date ? format(value, 'EEE d MMM yyyy') : 'Pick a date'}
          </Text>
        </Picker>
        {due.date && due.time ? (
          <Picker
            mode="time"
            value={value}
            onPick={(date) => due$.time.set(format(date, 'HH:mm'))}
          >
            <Clock size={15} color={theme.mutedForeground} />
            <Text className="font-sans-medium text-[13px] text-foreground">
              {due.time}
            </Text>
          </Picker>
        ) : due.date ? (
          <Pressable
            onPress={() => due$.time.set('17:00')}
            className="min-h-12 flex-row items-center gap-2 rounded-xl border border-dashed border-border px-3"
          >
            <Clock size={15} color={theme.mutedForeground} />
            <Text className="text-[13px] text-muted-foreground">Add time</Text>
          </Pressable>
        ) : null}
        {due.date ? (
          <Pressable
            hitSlop={8}
            onPress={() => due$.set({ date: '', time: '' })}
            accessibilityLabel="Clear due date"
            className="flex-row items-center gap-1"
          >
            <X size={14} color={theme.mutedForeground} />
            <Caption>clear</Caption>
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}
