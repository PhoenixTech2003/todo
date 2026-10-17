import { Text } from '@/components/typography'
import { addMonths, format, isSameMonth, parseISO } from 'date-fns'
import * as Haptics from 'expo-haptics'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { useState } from 'react'
import { Modal, Pressable, View } from 'react-native'
import { Button, Caption, IconButton } from '@/components/ui'
import { dateKey, getMonthGrid } from '@/lib/calendar-month'
import { cn } from '@/lib/cn'
import { useTheme } from '@/lib/theme'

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

/**
 * The month calendar in a card in the middle of the screen, drawn like the
 * calendar tab's month used to be. Days with something due carry a dot;
 * picking a day closes it.
 */
export function CalendarDialog({
  open,
  ...month
}: MonthProps & { open: boolean }) {
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={month.onClose}
    >
      <Pressable
        accessibilityLabel="Close the calendar"
        onPress={month.onClose}
        className="flex-1 items-center justify-center bg-black/50 px-5"
      >
        {/* Keyed so each opening starts on the chosen day's month. */}
        {open && <Month key={month.value} {...month} />}
      </Pressable>
    </Modal>
  )
}

function Month({
  title,
  value,
  today,
  earliest,
  marked,
  onPick,
  onClose,
}: MonthProps) {
  const theme = useTheme()
  const [month, setMonth] = useState(() => parseISO(value))
  const { weeks } = getMonthGrid(month)
  const shift = (amount: number) => {
    void Haptics.selectionAsync()
    setMonth(addMonths(month, amount))
  }

  return (
    // Taps inside the card stay inside it.
    <Pressable
      onPress={() => undefined}
      className="w-full max-w-[400px] rounded-[28px] border border-hairline bg-card pb-3"
    >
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
      <View className="flex-row items-center justify-between px-3 pt-1">
        <Button
          label="Today"
          variant="ghost"
          size="sm"
          onPress={() => onPick(today)}
        />
        <Button label="Cancel" variant="ghost" size="sm" onPress={onClose} />
      </View>
    </Pressable>
  )
}
