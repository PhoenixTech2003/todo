import { View } from 'react-native'
import { FocusTimeline, TodayCards } from '@/components/focus/focus-record'
import { useFocus } from '@/components/focus/use-focus'
import { SheetBody, SheetTitle } from '@/components/ui'

/** The timer's sidebar, as a sheet where a phone has no room beside the clock. */
export default function FocusRecord() {
  const { today } = useFocus()
  return (
    <SheetBody>
      <SheetTitle eyebrow="Focus" title="Focus record" />
      <View className="gap-5">
        <TodayCards today={today} />
        <FocusTimeline today={today} />
      </View>
    </SheetBody>
  )
}
