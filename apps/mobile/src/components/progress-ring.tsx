import { Text } from '@/components/typography'
import { View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { overviewColors } from '@/lib/daily-overview'

/** A compact, scalable progress dial for the daily overview. */
export function ProgressRing({
  completed,
  total,
}: {
  completed: number
  total: number
}) {
  const progress = total > 0 ? Math.min(completed / total, 1) : 0
  const radius = 43
  const circumference = 2 * Math.PI * radius
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Daily completion"
      accessibilityValue={{
        min: 0,
        max: total || 1,
        now: completed,
        text: `${completed} of ${total} complete`,
      }}
      className="size-[104px] items-center justify-center"
    >
      <Svg width={104} height={104} style={{ position: 'absolute' }}>
        <Circle
          cx={52}
          cy={52}
          r={radius}
          fill="none"
          stroke={overviewColors.track}
          strokeWidth={5}
        />
        <Circle
          cx={52}
          cy={52}
          r={radius}
          fill="none"
          stroke={overviewColors.primary}
          strokeWidth={5}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - progress)}
          transform="rotate(-90 52 52)"
        />
      </Svg>
      <Text
        className="text-[25px] font-sans-semibold tracking-tight"
        style={{ color: overviewColors.foreground }}
      >
        {Math.round(progress * 100)}
        <Text className="text-[13px]">%</Text>
      </Text>
      <Text
        className="mt-1 font-sans-medium text-[8px] uppercase tracking-[2px]"
        style={{ color: overviewColors.muted }}
      >
        done
      </Text>
    </View>
  )
}
