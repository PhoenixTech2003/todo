import { router } from 'expo-router'
import { ArrowUpRight, Check, Landmark, Shuffle } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { GROUPS, KINDS } from '@todo/backend/convex/stoic/challenges'
import { Text } from '@/components/typography'
import { Button } from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useStoic, useStoicActions } from './use-stoic'

/** The day's Stoic challenge on Today, with its actions at hand. */
export function StoicCard() {
  const { today, overview } = useStoic()
  const actions = useStoicActions(today)
  const theme = useTheme()
  const day = overview?.today
  if (!overview || !day?.challenge) return null
  const { challenge } = day
  const pending = day.status === 'pending'
  return (
    <View className="gap-4 rounded-[24px] border border-hairline bg-card px-5 py-4">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open the Stoic challenge"
        onPress={() => router.push('/stoic')}
        className="flex-row items-start gap-3"
      >
        <Landmark size={18} color={pending ? theme.primary : theme.mutedForeground} />
        <View className="min-w-0 flex-1 gap-1">
          <Text className="text-[11px] uppercase tracking-[1.5px] text-muted-foreground">
            Stoic challenge · {KINDS[challenge.kind]}
            {overview.stats.streak > 1 ? ` · ${overview.stats.streak}-day streak` : ''}
          </Text>
          <Text
            className="text-[15px] font-sans-semibold text-foreground"
            style={pending ? undefined : { textDecorationLine: 'line-through', color: theme.mutedForeground }}
          >
            {challenge.text}
          </Text>
          <Text className="text-[12px] text-muted-foreground">{GROUPS[challenge.group].title}</Text>
        </View>
        <ArrowUpRight size={16} color={theme.mutedForeground} />
      </Pressable>
      {pending ? (
        <View className="flex-row gap-2">
          <Button label="Done" icon={Check} size="sm" className="flex-1" onPress={actions.done} />
          <Button label="Skip" variant="outline" size="sm" className="flex-1" onPress={actions.skip} />
          {!day.rerolled && (
            <Button
              label="Swap"
              icon={Shuffle}
              variant="ghost"
              size="sm"
              accessibilityLabel="Swap for another challenge, once a day"
              onPress={actions.reroll}
            />
          )}
        </View>
      ) : (
        <Pressable onPress={() => router.push('/stoic')} accessibilityRole="button">
          <Text className="text-[12px] text-muted-foreground">
            {day.status === 'done' ? 'Done.' : 'Skipped.'}{' '}
            {day.reviewed ? (
              `Graded ${day.grade ?? ''}.`
            ) : (
              <Text className="text-[12px] font-sans-semibold" style={{ color: theme.primary }}>
                Grade your day
              </Text>
            )}
          </Text>
        </Pressable>
      )}
    </View>
  )
}
