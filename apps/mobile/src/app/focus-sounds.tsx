import { Host, Slider } from '@expo/ui'
import {
  AudioLines,
  CloudRain,
  Music2,
  Radio,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react-native'
import { View } from 'react-native'
import { sounds, useMixer } from '@todo/backend/focus-sounds'
import { mixer } from '@/components/focus/sound-player'
import { Text } from '@/components/typography'
import { Button, IconButton, SheetBody, SheetTitle } from '@/components/ui'
import { useTheme } from '@/lib/theme'

const icons = {
  rain: CloudRain,
  river: Waves,
  forest: Trees,
  brown: AudioLines,
  pink: Wind,
  white: Radio,
  music: Music2,
}

export default function FocusSounds() {
  const theme = useTheme()
  const { levels, silent, selected, toggleSilence, toggle, setLevel } =
    useMixer(mixer)
  return (
    <SheetBody>
      <SheetTitle
        eyebrow="Focus"
        title="Focus sounds"
        subtitle="Mix sounds here to preview them. Your mix plays during focus blocks while the app is open."
      />
      <View className="gap-3">
        {sounds.map(({ id, label }) => {
          const level = levels[id] ?? 0
          return (
            <View key={id} className="flex-row items-center gap-4">
              <IconButton
                icon={icons[id]}
                label={label}
                accessibilityState={{ selected: level > 0 }}
                tone={level ? 'primary' : 'muted'}
                onPress={() => toggle(id)}
              />
              <View className="min-w-0 flex-1">
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="flex-1 font-sans-semibold text-[14px] text-foreground">
                    {label}
                  </Text>
                  <Text
                    className="text-sm text-muted-foreground"
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {level}%
                  </Text>
                </View>
                <Host
                  matchContents={{ vertical: true }}
                  style={{ width: '100%' }}
                  seedColor={theme.primary}
                  accessibilityLabel={`${label} volume`}
                >
                  <Slider
                    value={level}
                    max={100}
                    onValueChange={(value) => setLevel(id, value)}
                  />
                </Host>
              </View>
            </View>
          )
        })}
      </View>
      <Button
        variant="outline"
        disabled={!selected}
        icon={silent && selected ? Volume2 : VolumeX}
        label={silent && selected ? 'Restore mix' : 'Silence'}
        onPress={toggleSilence}
      />
    </SheetBody>
  )
}
