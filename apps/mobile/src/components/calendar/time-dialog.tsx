import { Text } from '@/components/typography'
import * as Haptics from 'expo-haptics'
import { useState } from 'react'
import { Modal, Pressable, View } from 'react-native'
import { Button, Caption } from '@/components/ui'
import { cn } from '@/lib/cn'

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)
const pad = (n: number) => String(n).padStart(2, '0')

/** An hour and a minute picked from grids, in a card in the middle of the screen. */
export function TimeDialog({
  open,
  value,
  onPick,
  onClose,
}: {
  open: boolean
  value: Date
  onPick: (hours: number, minutes: number) => void
  onClose: () => void
}) {
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityLabel="Close the time picker"
        onPress={onClose}
        className="flex-1 items-center justify-center bg-black/50 px-5"
      >
        {/* Keyed so each opening starts from the current time. */}
        {open && (
          <Grids
            key={value.getTime()}
            value={value}
            onPick={onPick}
            onClose={onClose}
          />
        )}
      </Pressable>
    </Modal>
  )
}

function Grids({
  value,
  onPick,
  onClose,
}: {
  value: Date
  onPick: (hours: number, minutes: number) => void
  onClose: () => void
}) {
  const [hours, setHours] = useState(value.getHours())
  const [minutes, setMinutes] = useState(value.getMinutes())
  const choose = (set: (n: number) => void, n: number) => {
    void Haptics.selectionAsync()
    set(n)
  }
  return (
    // Taps inside the card stay inside it.
    <Pressable
      onPress={() => undefined}
      className="w-full max-w-[400px] gap-4 rounded-[28px] border border-hairline bg-card p-5"
    >
      <Text
        accessibilityRole="header"
        className="text-center text-[34px] font-sans-semibold tracking-[-1px] text-foreground"
      >
        {pad(hours)}:{pad(minutes)}
      </Text>
      <Grid
        label="Hour"
        options={HOURS}
        selected={hours}
        onSelect={(n) => choose(setHours, n)}
      />
      <Grid
        label="Minute"
        options={MINUTES}
        selected={minutes}
        onSelect={(n) => choose(setMinutes, n)}
      />
      <View className="flex-row justify-end gap-2">
        <Button label="Cancel" variant="ghost" size="sm" onPress={onClose} />
        <Button label="Done" size="sm" onPress={() => onPick(hours, minutes)} />
      </View>
    </Pressable>
  )
}

function Grid({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string
  options: Array<number>
  selected: number
  onSelect: (n: number) => void
}) {
  return (
    <View className="gap-2">
      <Caption className="uppercase tracking-widest">{label}</Caption>
      <View accessibilityRole="radiogroup" className="flex-row flex-wrap">
        {options.map((option) => {
          const active = option === selected
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={`${label} ${pad(option)}`}
              onPress={() => onSelect(option)}
              className="w-1/6 p-0.5"
            >
              <View
                className={cn(
                  'min-h-10 items-center justify-center rounded-xl',
                  active ? 'bg-primary' : 'bg-muted',
                )}
              >
                <Text
                  className={cn(
                    'text-[14px] font-sans-medium',
                    active ? 'text-primary-foreground' : 'text-foreground',
                  )}
                >
                  {pad(option)}
                </Text>
              </View>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
