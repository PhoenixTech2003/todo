import { Text, TextInput } from '@/components/typography'
import { useMutation, useQuery } from 'convex/react'
import { format } from 'date-fns'
import { router } from 'expo-router'
import { useState } from 'react'
import { Switch, View } from 'react-native'
import { api } from '@todo/backend/convex/_generated/api'
import { LIMITS, firstHoursPomos } from '@todo/backend/convex/pomodoro/timer'
import type { PomodoroSettings } from '@todo/backend/convex/pomodoro/timer'
import { Button, Caption, SheetBody, SheetTitle } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { showToast } from '@/state/ui'

const NUMBERS: Array<{ key: keyof typeof LIMITS; label: string }> = [
  { key: 'focusMinutes', label: 'Focus (minutes)' },
  { key: 'shortBreakMinutes', label: 'Short break (minutes)' },
  { key: 'longBreakMinutes', label: 'Long break (minutes)' },
  { key: 'longBreakEvery', label: 'Long break every (pomodoros)' },
]
const SWITCHES = [
  { key: 'autoStartBreaks', label: 'Start breaks by themselves' },
  { key: 'autoStartFocus', label: 'Start focus after a break by itself' },
  { key: 'sound', label: 'Chime on web and desktop' },
] as const

export default function FocusSettings() {
  const theme = useTheme()
  const today = format(new Date(), 'yyyy-MM-dd')
  const current = useQuery(api.pomodoro.queries.current, { today })
  const save = useMutation(api.pomodoro.mutations.updateSettings)
  const [edited, setDraft] = useState<PomodoroSettings>()
  const draft = edited ?? current?.settings
  if (!draft) return <SheetBody>{null}</SheetBody>
  const valid = NUMBERS.every(({ key }) => {
    const { min, max } = LIMITS[key]
    return Number.isInteger(draft[key]) && draft[key] >= min && draft[key] <= max
  })
  return (
    <SheetBody>
      <SheetTitle
        eyebrow="Focus"
        title="Pomodoro settings"
        subtitle="These follow you to every device."
      />
      {NUMBERS.map(({ key, label }) => (
        <View key={key} className="gap-1.5">
          <Caption>{label}</Caption>
          <TextInput
            keyboardType="number-pad"
            accessibilityLabel={label}
            value={Number.isNaN(draft[key]) ? '' : String(draft[key])}
            onChangeText={(text) =>
              setDraft({ ...draft, [key]: parseInt(text, 10) })
            }
            className="min-h-12 rounded-2xl border border-control-border bg-card px-4 text-[15px] text-foreground"
          />
        </View>
      ))}
      {SWITCHES.map(({ key, label }) => (
        <View key={key} className="min-h-12 flex-row items-center justify-between gap-4">
          <Text className="flex-1 text-[14px] text-foreground">{label}</Text>
          <Switch
            accessibilityLabel={label}
            value={draft[key]}
            onValueChange={(value) => setDraft({ ...draft, [key]: value })}
            trackColor={{ true: theme.primary }}
          />
        </View>
      ))}
      {valid && (
        <Text className="rounded-2xl bg-muted px-4 py-3 text-[13px] text-muted-foreground">
          Your first 3 hours come to {firstHoursPomos(draft)} pomodoros, breaks
          included.
        </Text>
      )}
      <Button
        label="Save"
        disabled={!valid}
        onPress={() => {
          save(draft)
            .then(() => router.back())
            .catch(() => showToast('Could not save your settings', 'error'))
        }}
      />
    </SheetBody>
  )
}
