import { View } from 'react-native'
import { Star } from 'lucide-react-native'
import { perLevel, taskProgress } from '@todo/backend/progress'
import { Text } from '@/components/typography'
import { palette } from '@/lib/palette'

export function TaskLevel({ completed }: { completed: number }) {
  const { level, xp } = taskProgress(completed)
  const colors = palette.dark
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Level ${level}, task XP`}
      accessibilityValue={{ min: 0, max: perLevel, now: xp }}
      accessibilityLiveRegion="polite"
      className="gap-2"
    >
      <View className="flex-row items-center gap-2">
        <Star size={15} color={colors.primary} fill={colors.primary} />
        <Text
          className="flex-1 font-sans-bold text-[14px]"
          style={{ color: colors.primary }}
        >
          Level {level}
        </Text>
        <Text
          className="font-sans-semibold text-[12px]"
          style={{ color: colors.foreground }}
        >
          {xp} / {perLevel} XP
        </Text>
      </View>
      <View
        className="h-2 overflow-hidden rounded-full"
        style={{ backgroundColor: colors.border }}
      >
        <View
          className="h-full rounded-full"
          style={{
            width: `${(100 * xp) / perLevel}%`,
            backgroundColor: colors.primary,
          }}
        />
      </View>
    </View>
  )
}
