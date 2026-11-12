import { Text, TextInput } from '@/components/typography'
import { addDays, format, parse, parseISO } from 'date-fns'
import { CalendarDays, Clock, X } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useRef, useState } from 'react'
import type { TextInput as NativeTextInput } from 'react-native'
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
  agenda = false,
}: {
  mode: 'date' | 'time'
  value: Date
  onPick: (date: Date) => void
  children: ReactNode
  /** The month marks and shows what is already due (date mode). */
  agenda?: boolean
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
          agenda={agenda}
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
  agenda = false,
}: {
  due$: Observable<Due>
  label?: string
  /** Show what is already due on each day of the month picker. */
  agenda?: boolean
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
          agenda={agenda}
          value={value}
          onPick={(date) => set({ date: format(date, 'yyyy-MM-dd') })}
        >
          <CalendarDays size={15} color={theme.mutedForeground} />
          <Text className="font-sans-medium text-[13px] text-foreground">
            {due.date ? format(value, 'EEE d MMM yyyy') : 'Pick a date'}
          </Text>
        </Picker>
        {due.date ? (
          <TimeField value={due.time} onChange={(time) => set({ time })} />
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

const digits = (raw: string) => raw.replace(/\D/g, '').slice(0, 2)

/**
 * A typed time, as Notes asks for a brainstorming task's: hour and minutes in
 * their own boxes with a fixed colon. Saved once both read as a time; both
 * left empty means no time.
 */
function TimeField({
  value,
  onChange,
}: {
  value: string
  onChange: (time: string) => void
}) {
  const theme = useTheme()
  const [hh, setHh] = useState(value.slice(0, 2))
  const [mm, setMm] = useState(value.slice(3, 5))
  const [error, setError] = useState('')
  // A time set from outside, like a date found in the title, replaces the boxes.
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    setHh(value.slice(0, 2))
    setMm(value.slice(3, 5))
  }
  const minutesRef = useRef<NativeTextInput>(null)

  const commit = (h = hh, m = mm) => {
    if (!h && !m) {
      setError('')
      if (value) onChange('')
      return
    }
    if (!h || !m) return setError('Enter both the hour and the minutes.')
    if (Number(h) > 23) return setError('Hours go from 00 to 23.')
    if (Number(m) > 59) return setError('Minutes go from 00 to 59.')
    setError('')
    const time = `${h.padStart(2, '0')}:${m.padStart(2, '0')}`
    if (time !== value) onChange(time)
  }

  const boxProps = {
    onSubmitEditing: () => commit(),
    placeholderTextColor: theme.mutedForeground,
    selectionColor: theme.primary,
    keyboardType: 'number-pad',
    selectTextOnFocus: true,
    maxLength: 2,
    textAlign: 'center',
    textAlignVertical: 'center',
    className:
      'h-12 w-14 rounded-xl border bg-card font-sans-medium text-[15px] text-foreground',
    style: { borderColor: error ? theme.destructive : theme.controlBorder },
  } as const

  return (
    <View className="gap-1">
      <View className="flex-row items-center gap-1.5">
        <Clock size={15} color={theme.mutedForeground} />
        <TextInput
          {...boxProps}
          value={hh}
          accessibilityLabel="Hour"
          placeholder="HH"
          onChangeText={(text) => {
            const next = digits(text)
            setHh(next)
            setError('')
            if (next.length === 2) minutesRef.current?.focus()
          }}
          onBlur={() => mm && commit()}
        />
        <Text className="font-sans-semibold text-muted-foreground">:</Text>
        <TextInput
          {...boxProps}
          ref={minutesRef}
          value={mm}
          accessibilityLabel="Minutes"
          placeholder="MM"
          onChangeText={(text) => {
            const next = digits(text)
            setMm(next)
            setError('')
            if (next.length === 2 && hh) commit(hh, next)
          }}
          onBlur={() => commit()}
        />
      </View>
      {error ? (
        <Text className="text-xs" style={{ color: theme.destructive }}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}
