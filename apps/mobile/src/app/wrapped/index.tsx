import { Pressable, View } from 'react-native'
import { router } from 'expo-router'
import { useQuery } from 'convex/react'
import { format, parseISO } from 'date-fns'
import { api } from '@todo/backend/convex/_generated/api'
import { TONES, nounOf, rangeLabel } from '@todo/backend/convex/wrapped/cards'
import type { Tone, WrapLike } from '@todo/backend/convex/wrapped/cards'
import { Text } from '@/components/typography'
import { Caption, Screen } from '@/components/ui'
import { Skeleton, usePages, Pager } from '@/components/paging'
import { usePreview } from '@/components/wrapped/use-wraps'
import { cn } from '@/lib/cn'

const WEEK_TONES: Array<Tone> = ['tide', 'moss', 'plum', 'ink']

/** Finished weeks, months and years, and the ones in progress, each opening as a story. */
export default function Wrapped() {
  const week = usePreview('week')
  const month = usePreview('month')
  const year = usePreview('year')
  const wraps = useQuery(api.wrapped.queries.list, {})
  const archive = usePages(wraps ?? [], undefined, 8)
  const open = (id: string) => router.push({ pathname: '/wrapped/[id]', params: { id } })

  return (
    <Screen back title="Wrapped" subtitle="How your weeks, months and years went">
      <View className="gap-8">
        <View className="gap-3">
          <Text className="text-[15px] font-sans-semibold text-foreground">In progress</Text>
          <View className="flex-row flex-wrap gap-3">
            {week ? (
              <Tile wrap={week} tone="ember" title="This week so far" onPress={() => open('week')} />
            ) : (
              <TileSkeleton />
            )}
            {month ? (
              <Tile
                wrap={month}
                tone="gold"
                title={`${nounOf(month)} so far`}
                onPress={() => open('month')}
              />
            ) : (
              <TileSkeleton />
            )}
            {/* The year takes its own row, so it is wide rather than tall. */}
            {year && (
              <Tile
                wrap={year}
                tone="tide"
                title={`${nounOf(year)} so far`}
                wide
                onPress={() => open('year')}
              />
            )}
          </View>
        </View>
        <View className="gap-3">
          <Text className="text-[15px] font-sans-semibold text-foreground">Finished</Text>
          {wraps === undefined ? (
            <View className="flex-row gap-3">
              <TileSkeleton />
              <TileSkeleton />
            </View>
          ) : wraps.length ? (
            <View className="flex-row flex-wrap gap-3">
              {archive.visible.map((wrap, i) => (
                <Tile
                  key={wrap._id}
                  wrap={wrap}
                  tone={
                    wrap.period === 'year'
                      ? 'gold'
                      : wrap.period === 'month'
                        ? 'ember'
                        : WEEK_TONES[(i + archive.controls.start) % WEEK_TONES.length]
                  }
                  title={
                    wrap.period === 'week'
                      ? `Week of ${format(parseISO(wrap.start), 'd MMM')}`
                      : nounOf(wrap)
                  }
                  onPress={() => open(wrap._id)}
                />
              ))}
            </View>
          ) : (
            <Caption className="leading-5">
              Your first wrap arrives next Monday at 09:00, with a notification. Until then, open this
              week so far.
            </Caption>
          )}
          <Pager page={archive.controls} />
        </View>
      </View>
    </Screen>
  )
}

function Tile({
  wrap,
  tone,
  title,
  wide,
  onPress,
}: {
  wrap: WrapLike
  tone: Tone
  title: string
  wide?: boolean
  onPress: () => void
}) {
  const { background, foreground } = TONES[tone]
  const color = { color: foreground }
  const { tasks, habits } = wrap.stats
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${rangeLabel(wrap)}`}
      onPress={onPress}
      className={cn(
        'justify-between rounded-[24px] p-4 active:opacity-85',
        wide ? 'aspect-[2/1]' : 'aspect-[4/5]',
      )}
      style={{ backgroundColor: background, flexBasis: '47%', flexGrow: 1 }}
    >
      <View className="gap-0.5">
        <Text className="font-sans-bold" style={[color, { fontSize: 17, lineHeight: 20 }]}>
          {title}
        </Text>
        <Text style={[color, { fontSize: 12, opacity: 0.75 }]}>{rangeLabel(wrap)}</Text>
      </View>
      <View>
        <Text
          className="font-sans-bold"
          style={[color, { fontSize: 60, lineHeight: 62, letterSpacing: -3.5, marginLeft: -2 }]}
        >
          {tasks.completed}
        </Text>
        <Text className="font-sans-medium" style={[color, { fontSize: 12, opacity: 0.8 }]}>
          {tasks.completed === 1 ? 'task' : 'tasks'} done{'\n'}
          {habits.checkIns} {habits.checkIns === 1 ? 'check-in' : 'check-ins'}
        </Text>
      </View>
    </Pressable>
  )
}

function TileSkeleton() {
  return (
    <View className="flex-1">
      <Skeleton width="100%" height={210} radius={24} />
    </View>
  )
}
