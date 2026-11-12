import { Text } from '@/components/typography'
import { addMonths, format, isSameMonth, parseISO } from 'date-fns'
import * as Haptics from 'expo-haptics'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useState } from 'react'
import { Modal, Pressable, StyleSheet, View } from 'react-native'
import type { ReactNode } from 'react'
import { Button, Caption, IconButton } from '@/components/ui'
import { dateKey, getMonthGrid } from '@/lib/calendar-month'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'
import { AgendaMonth } from './day-agenda'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

type MonthProps = {
  title: string
  /** The day shown as chosen, `yyyy-MM-dd`. */
  value: string
  today: string
  /** Days before this one can't be picked, `yyyy-MM-dd`. */
  earliest?: string
  /** Days that have something due, `yyyy-MM-dd`. */
  marked: ReadonlySet<string>
  onPick: (date: string) => void
  onClose: () => void
}

/** What the agenda adds to a month: tracking it, holding a day, a panel. */
export type MonthExtras = {
  onMonthChange?: (month: Date) => void
  /** Holding a day, e.g. to peek at what is due on it. */
  onHoldDay?: (date: string) => void
  /** A day outlined as the one being looked at, `yyyy-MM-dd`. */
  peeking?: string
  /** Shown between the grid and the buttons. */
  children?: ReactNode
}

/**
 * The month calendar in a card in the middle of the screen, drawn like the
 * calendar tab's month used to be. Days with something due carry a dot;
 * picking a day closes it.
 */
export function CalendarDialog({
  open,
  agenda = false,
  ...month
}: MonthProps & {
  open: boolean
  /** Mark days with todos and Notes tasks; hold one to see and move them. */
  agenda?: boolean
}) {
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={month.onClose}
    >
      <View className="flex-1 items-center justify-center bg-black/50 px-5">
        {/* The backdrop sits behind the card rather than around it: a
            touchable around the card would take the touches its scrolling
            day panel needs. */}
        <Pressable
          accessibilityLabel="Close the calendar"
          onPress={month.onClose}
          style={StyleSheet.absoluteFill}
        />
        {/* Keyed so each opening starts on the chosen day's month. */}
        {open &&
          (agenda ? (
            <AgendaMonth key={month.value} {...month} />
          ) : (
            <Month key={month.value} {...month} />
          ))}
      </View>
    </Modal>
  )
}

export function Month({
  title,
  value,
  today,
  earliest,
  marked,
  onPick,
  onClose,
  onMonthChange,
  onHoldDay,
  peeking,
  children,
}: MonthProps & MonthExtras) {
  const theme = useTheme()
  const [month, setMonth] = useState(() => parseISO(value))
  const { weeks } = getMonthGrid(month)
  const shift = (amount: number) => {
    void Haptics.selectionAsync()
    const next = addMonths(month, amount)
    setMonth(next)
    onMonthChange?.(next)
  }

  return (
    <View className="w-full max-w-[400px] rounded-[28px] border border-hairline bg-card pb-3">
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        className="px-5 pt-5 text-[13px] text-muted-foreground"
      >
        {title}
      </Text>
      <View className="flex-row items-center justify-between gap-2 px-4 pb-1 pt-2">
        <IconButton
          icon={ChevronLeft}
          label="Previous month"
          onPress={() => shift(-1)}
        />
        <Text className="text-[17px] font-sans-semibold text-foreground">
          {format(month, 'MMMM yyyy')}
        </Text>
        <IconButton
          icon={ChevronRight}
          label="Next month"
          onPress={() => shift(1)}
        />
      </View>
      <View className="flex-row px-3 pb-2 pt-3">
        {WEEKDAYS.map((day, i) => (
          <Caption key={i} className="flex-1 text-center font-sans-semibold">
            {day}
          </Caption>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={dateKey(week[0])} className="flex-row px-3">
          {week.map((day) => {
            const key = dateKey(day)
            const chosen = key === value
            const blocked = !!earliest && key < earliest
            return (
              <Pressable
                key={key}
                disabled={blocked}
                onPress={() => {
                  void Haptics.selectionAsync()
                  onPick(key)
                }}
                onLongPress={
                  onHoldDay
                    ? () => {
                        void Haptics.impactAsync(
                          Haptics.ImpactFeedbackStyle.Light,
                        )
                        onHoldDay(key)
                      }
                    : undefined
                }
                delayLongPress={300}
                accessibilityRole="button"
                accessibilityState={{ selected: chosen, disabled: blocked }}
                accessibilityLabel={`${format(day, 'EEEE d MMMM')}${marked.has(key) ? ', has tasks' : ''}`}
                className={cn(
                  'min-h-14 flex-1 items-center gap-1 py-1.5',
                  blocked && 'opacity-30',
                )}
              >
                <View
                  className={cn(
                    'size-9 items-center justify-center rounded-2xl',
                    chosen && 'bg-primary',
                    !chosen && key === today && 'border border-primary',
                    !chosen && key === peeking && 'bg-muted',
                  )}
                >
                  <Text
                    className={cn(
                      'text-[15px] font-sans-medium',
                      chosen
                        ? 'text-primary-foreground'
                        : isSameMonth(day, month)
                          ? 'text-foreground'
                          : 'text-muted-foreground',
                    )}
                  >
                    {format(day, 'd')}
                  </Text>
                </View>
                <View
                  className="size-1.5 rounded-full"
                  style={{
                    backgroundColor: marked.has(key)
                      ? theme.primary
                      : 'transparent',
                  }}
                />
              </Pressable>
            )
          })}
        </View>
      ))}
      {children}
      <View className="flex-row items-center justify-between px-3 pt-1">
        <Button
          label="Today"
          variant="ghost"
          size="sm"
          onPress={() => onPick(today)}
        />
        <Button label="Cancel" variant="ghost" size="sm" onPress={onClose} />
      </View>
    </View>
  )
}
