import { Text } from '@/components/typography'
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker'
import { useEffect, useRef } from 'react'
import { Modal, Platform, Pressable, View } from 'react-native'
import { Button } from '@/components/ui'
import { useAppColorScheme, useTheme } from '@/lib/theme'

/**
 * A month calendar in the middle of the screen: the system's date dialog on
 * Android, the inline calendar in a card on iOS. Picking a day closes it.
 */
export function CalendarDialog({
  open,
  title,
  value,
  minimumDate,
  onPick,
  onClose,
}: {
  open: boolean
  title: string
  value: Date
  minimumDate?: Date
  onPick: (date: Date) => void
  onClose: () => void
}) {
  const theme = useTheme()
  const scheme = useAppColorScheme()
  // What the dialog opens with, read when it opens rather than on each render.
  const latest = useRef({ title, value, minimumDate, onPick, onClose })
  useEffect(() => {
    latest.current = { title, value, minimumDate, onPick, onClose }
  })

  // Android's own dialog is already centred: open it once each time this opens.
  useEffect(() => {
    if (!open || Platform.OS !== 'android') return
    const { title, value, minimumDate, onPick, onClose } = latest.current
    DateTimePickerAndroid.open({
      mode: 'date',
      value,
      minimumDate,
      title,
      onChange: (event, date) => {
        if (event.type === 'set' && date) onPick(date)
        else onClose()
      },
    })
  }, [open])

  if (Platform.OS === 'android') return null
  return (
    <Modal
      visible={open}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        accessibilityLabel="Close the calendar"
        onPress={onClose}
        className="flex-1 items-center justify-center bg-black/50 px-5"
      >
        {/* Taps inside the card stay inside it. */}
        <Pressable
          onPress={() => undefined}
          className="w-full max-w-[380px] gap-2 rounded-[28px] border border-hairline bg-card p-4"
        >
          <Text
            accessibilityRole="header"
            className="px-2 pt-1 text-[17px] font-sans-semibold text-foreground"
          >
            {title}
          </Text>
          <DateTimePicker
            mode="date"
            display="inline"
            value={value}
            minimumDate={minimumDate}
            accentColor={theme.primary}
            themeVariant={scheme}
            onChange={(_, date) => date && onPick(date)}
          />
          <View className="flex-row justify-end">
            <Button
              label="Cancel"
              variant="ghost"
              size="sm"
              onPress={onClose}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}
