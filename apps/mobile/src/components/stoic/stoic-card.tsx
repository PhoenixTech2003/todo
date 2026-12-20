import { router } from 'expo-router'
import { Landmark, ArrowUpRight } from 'lucide-react-native'
import { Image, Pressable, View } from 'react-native'
import { GROUPS, KINDS, LEVELS } from '@todo/backend/convex/stoic/challenges'
import { Text } from '@/components/typography'
import { useStoic, useStoicActions } from './use-stoic'
import type { StoicDay } from './use-stoic'

export function StoicCard() {
  const { today, overview } = useStoic()
  return overview?.today ? (
    <StoicChallenge
      date={today}
      day={overview.today}
      streak={overview.stats.streak}
      compact
    />
  ) : null
}
export function StoicChallenge({
  date,
  day,
  streak,
  compact = false,
}: {
  date: string
  day: StoicDay
  streak: number
  compact?: boolean
}) {
  const actions = useStoicActions(date)
  const c = day.challenge
  if (!c) return null
  const group = GROUPS[c.group]
  return (
    <View
      className="overflow-hidden rounded-[24px]"
      style={{ backgroundColor: '#10204a' }}
    >
      <View style={{ aspectRatio: 3 }}>
        <Image
          source={require('../../../../../assets/stoic.jpg')}
          accessible={false}
          style={{ width: '100%', height: '100%' }}
        />
        {compact && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/stoic')}
            className="absolute left-4 top-3 min-h-11 flex-row items-center gap-2"
          >
            <Landmark size={17} color="#ffda9d" />
            <Text className="font-sans-semibold text-white">
              Stoic challenge
            </Text>
            <ArrowUpRight size={16} color="#fff" />
          </Pressable>
        )}
      </View>
      <View className="gap-3 p-5">
        <Text
          className="font-sans-semibold text-[13px]"
          style={{ color: '#ffda9d' }}
        >
          {compact ? '' : group.title + ' · '}
          {KINDS[c.kind]} · {LEVELS[c.level]}
          {streak > 1 ? ' · ' + streak + ' days running' : ''}
        </Text>
        <Text
          style={{ fontFamily: 'Marcellus', color: '#fff7ea' }}
          className="text-[23px] leading-[31px]"
        >
          {c.text}
        </Text>
        <Text style={{ color: '#dce8ff' }} className="text-[14px] leading-5">
          {group.lesson}
        </Text>
        <View className="mt-1 flex-row flex-wrap items-center gap-2">
          {day.status === 'pending' ? (
            <>
              <Action primary label="Done" onPress={actions.done} />
              <Action label="Skip" onPress={actions.skip} />
              {!day.rerolled && (
                <Action label="Swap" onPress={actions.reroll} />
              )}
            </>
          ) : (
            <>
              <Text className="text-white">
                {day.status === 'done' ? 'Completed' : 'Skipped'}
              </Text>
              <Action label="Undo" onPress={actions.reopen} />
              {compact && (
                <Action
                  onPress={() => router.push('/stoic')}
                  label={
                    day.reviewed
                      ? 'Reviewed ' + (day.grade ?? '')
                      : 'Grade your day'
                  }
                />
              )}
            </>
          )}
        </View>
      </View>
    </View>
  )
}
function Action({
  label,
  onPress,
  primary = false,
}: {
  label: string
  onPress: () => void
  primary?: boolean
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="min-h-11 items-center justify-center rounded-xl px-4 active:opacity-70"
      style={{ backgroundColor: primary ? '#ffda9d' : '#ffffff1a' }}
    >
      <Text
        className="font-sans-semibold text-[14px]"
        style={{ color: primary ? '#10204a' : '#fff' }}
      >
        {label}
      </Text>
    </Pressable>
  )
}
