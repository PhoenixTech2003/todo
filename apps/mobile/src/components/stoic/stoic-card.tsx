import { router } from 'expo-router'
import { Landmark } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { GROUPS, KINDS, TABLET } from '@todo/backend/convex/stoic/challenges'
import type { ReactNode } from 'react'
import { Text } from '@/components/typography'
import { useStoic, useStoicActions } from './use-stoic'

const INSCRIPTION = { fontFamily: 'Marcellus' } as const

/**
 * The day's Stoic challenge on Today: not another card but a bronze tablet,
 * its challenge set in inscriptional letters inside a brass frame.
 */
export function StoicCard() {
  const { today, overview } = useStoic()
  const actions = useStoicActions(today)
  const day = overview?.today
  if (!overview || !day?.challenge) return null
  const { challenge } = day
  const pending = day.status === 'pending'
  const streak = overview.stats.streak
  return (
    <View className="rounded-[24px] p-1.5" style={{ backgroundColor: TABLET.patina }}>
      {/* The cast frame: a brass rule set in from the tablet's edge. */}
      <View
        className="gap-4 rounded-[19px] px-5 py-5"
        style={{ borderWidth: 1, borderColor: `${TABLET.brass}8C` }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open the Stoic challenge"
          onPress={() => router.push('/stoic')}
          className="min-h-8 flex-row items-center gap-2.5"
        >
          <Landmark size={16} color={TABLET.brass} />
          <Text className="flex-1 text-[15px]" style={[INSCRIPTION, { color: TABLET.brass }]}>
            Stoic challenge
          </Text>
          <Text className="text-[13px]" style={{ color: TABLET.faded }}>
            {KINDS[challenge.kind]}
          </Text>
        </Pressable>

        <View className="gap-2">
          <Text
            className="text-[22px] leading-[30px]"
            style={[
              INSCRIPTION,
              pending
                ? { color: TABLET.stone }
                : {
                    color: TABLET.faded,
                    textDecorationLine: 'line-through',
                    textDecorationColor: TABLET.brass,
                  },
            ]}
          >
            {challenge.text}
          </Text>
          <Text className="text-[13px] leading-5" style={{ color: TABLET.faded }}>
            {GROUPS[challenge.group].lesson}
          </Text>
        </View>

        {pending ? (
          <View className="flex-row flex-wrap items-center gap-2">
            <TabletButton tone="brass" label="Done" onPress={actions.done} />
            <TabletButton tone="stone" label="Skip" onPress={actions.skip} />
            {!day.rerolled && (
              <TabletButton tone="plain" label="Swap" onPress={actions.reroll}>
                Swap for another challenge, once a day
              </TabletButton>
            )}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/stoic')}
            className="min-h-8 justify-center"
          >
            <Text className="text-[14px]" style={{ color: TABLET.stone }}>
              {day.status === 'done' ? 'Passed.' : 'Skipped.'}{' '}
              <Text
                className="text-[14px] font-sans-semibold"
                style={{ color: day.reviewed ? TABLET.faded : TABLET.brass }}
              >
                {day.reviewed ? `Graded ${day.grade ?? ''}.` : 'Grade your day'}
              </Text>
            </Text>
          </Pressable>
        )}
        {streak > 1 && (
          <Text className="text-[12px]" style={{ color: TABLET.faded }}>
            {streak} days running
          </Text>
        )}
      </View>
    </View>
  )
}

function TabletButton({
  tone,
  label,
  onPress,
  children,
}: {
  tone: 'brass' | 'stone' | 'plain'
  label: string
  onPress: () => void
  /** A fuller description for screen readers. */
  children?: ReactNode
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={typeof children === 'string' ? children : label}
      onPress={onPress}
      className="min-h-11 items-center justify-center rounded-xl px-5"
      style={({ pressed }) => ({
        backgroundColor:
          tone === 'brass' ? TABLET.brass : pressed ? TABLET.patinaLight : 'transparent',
        borderWidth: tone === 'stone' ? 1 : 0,
        borderColor: `${TABLET.stone}59`,
        opacity: pressed && tone === 'brass' ? 0.85 : 1,
      })}
    >
      <Text
        className="text-[14px] font-sans-semibold"
        style={{
          color:
            tone === 'brass' ? TABLET.patina : tone === 'stone' ? TABLET.stone : TABLET.faded,
        }}
      >
        {label}
      </Text>
    </Pressable>
  )
}
