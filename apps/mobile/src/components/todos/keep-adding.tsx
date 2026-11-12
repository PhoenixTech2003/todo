import { Text } from '@/components/typography'
import { Switch, View } from 'react-native'
import { useValue } from '@legendapp/state/react'
import { useTheme } from '@/lib/theme'
import { preferences$ } from '@/state/preferences'

/** Whether create sheets stay open after adding. Remembered on the device. */
export function useKeepAdding() {
  return !!useValue(preferences$.keepAdding)
}

/**
 * The "keep adding" switch, pinned at the top of a create sheet (pass its
 * index to `SheetBody`'s `stickyHeaderIndices`) so it stays in reach above
 * the keyboard.
 */
export function KeepAddingBar() {
  const theme = useTheme()
  const on = useKeepAdding()
  return (
    <View
      className="-mx-6 flex-row items-center justify-end gap-2.5 px-6 py-1.5"
      style={{ backgroundColor: theme.card }}
    >
      <Text className="text-[13px] font-sans-medium text-muted-foreground">
        Keep adding
      </Text>
      <Switch
        accessibilityLabel="Keep the sheet open after adding"
        value={on}
        onValueChange={(value) => preferences$.keepAdding.set(value)}
        trackColor={{ true: theme.primary }}
      />
    </View>
  )
}
