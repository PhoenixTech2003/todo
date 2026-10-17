import { Text } from '@/components/typography'
import { addDays, format, parse, parseISO } from 'date-fns'
import { CalendarDays, Clock, X } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useState } from 'react'
import { useValue } from '@legendapp/state/react'
import type { Observable } from '@legendapp/state'
import type { ReactNode } from 'react'
import { Caption, Choice } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { dateKey } from '@/lib/calendar-month'
import { CalendarDialog } from '@/components/calendar/calendar-dialog'
import { TimeDialog } from '@/components/calendar/time-dialog'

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

/**
 * A date or time button that opens the app's own picker in the middle of the
 * screen: the month calendar for a date, hour and minute grids for a time.
 * `onPick` gets `value` with only the picked part changed.
 */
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
  const [open, setOpen] = useState(false)
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOpen(true)}
        className="min-h-12 flex-row items-center gap-2 rounded-xl border border-control-border bg-card px-3 active:opacity-70"
      >
        {children}
      </Pressable>
      {mode === 'date' ? (
        <CalendarDialog
          open={open}
          title="Pick a date"
          value={dateKey(value)}
          today={dateKey(new Date())}
          marked={NONE}
          onPick={(key) => {
            setOpen(false)
            const picked = parseISO(key)
            picked.setHours(value.getHours(), value.getMinutes(), 0, 0)
            onPick(picked)
          }}
          onClose={() => setOpen(false)}
        />
      ) : (
        <TimeDialog
          open={open}
          value={value}
          onPick={(hours, minutes) => {
            setOpen(false)
            const picked = new Date(value)
            picked.setHours(hours, minutes, 0, 0)
            onPick(picked)
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
const NONE: ReadonlySet<string> = new Set()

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
  // Replace the object rather than set a child: an in-place change keeps its
  // reference, and the React Compiler skips renders for an unchanged one.
  const set = (change: Partial<Due>) => due$.set({ ...due$.peek(), ...change })
  return (
    <View className="gap-3">
      <Caption className="uppercase tracking-widest">{label}</Caption>
      <View className="flex-row flex-wrap gap-2">
        {QUICK_DAYS.map((quick) => {
          const date = format(addDays(new Date(), quick.days), 'yyyy-MM-dd')
          const active = due.date === date
          return (
            <Choice
              key={quick.label}
              label={quick.label}
              active={active}
              onPress={() => set({ date: active ? '' : date })}
            />
          )
        })}
      </View>
      <View className="flex-row flex-wrap items-center gap-3">
        <Picker
          mode="date"
          value={value}
          onPick={(date) => set({ date: format(date, 'yyyy-MM-dd') })}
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
            onPick={(date) => set({ time: format(date, 'HH:mm') })}
          >
            <Clock size={15} color={theme.mutedForeground} />
            <Text className="font-sans-medium text-[13px] text-foreground">
              {due.time}
            </Text>
          </Picker>
        ) : due.date ? (
          <Pressable
            onPress={() => set({ time: '17:00' })}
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
