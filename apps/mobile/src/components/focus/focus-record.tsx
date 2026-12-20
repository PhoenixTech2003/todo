import { Text } from '@/components/typography'
import { usePaginatedQuery, useQuery } from 'convex/react'
import { format, parseISO } from 'date-fns'
import { formatInTimeZone } from 'date-fns-tz'
import { View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { api } from '@todo/backend/convex/_generated/api'
import { hoursAndMinutes } from '@todo/backend/convex/pomodoro/timer'
import type { Doc } from '@todo/backend/convex/_generated/dataModel'
import { Button } from '@/components/ui'
import { useTheme } from '@/lib/theme'

type Session = Doc<'pomodoroSessions'>

const PAGE = 20

const timeOf = (session: Session, at: number) =>
  formatInTimeZone(at, session.timeZone, 'HH:mm')

/** Today's pomodoros and focus time. */
export function TodayCards({ today }: { today: string }) {
  const stats = useQuery(api.pomodoro.queries.today, { today })
  return (
    <View className="flex-row gap-3">
      <Card label="Today’s pomo" value={stats ? String(stats.pomos) : '–'} />
      <Card
        label="Today’s focus"
        value={stats ? hoursAndMinutes(stats.minutes) : '–'}
      />
    </View>
  )
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 rounded-[18px] border border-hairline bg-card p-4">
      <Text className="text-[12px] text-muted-foreground">{label}</Text>
      <Text className="mt-1 font-sans-bold text-[24px] tracking-tight text-foreground">
        {value}
      </Text>
    </View>
  )
}

/** Every focus block, today first, then earlier days a page at a time. */
export function FocusTimeline({ today }: { today: string }) {
  const current = useQuery(api.pomodoro.queries.today, { today })
  const { results, status, loadMore } = usePaginatedQuery(
    api.pomodoro.queries.history,
    { before: today },
    { initialNumItems: PAGE },
  )
  const days = new Map<string, Array<Session>>()
  for (const session of results)
    days.set(session.date, [...(days.get(session.date) ?? []), session])
  return (
    <View className="gap-5">
      <Day
        title="Today"
        sessions={current?.sessions ?? []}
        empty="Nothing yet today."
      />
      {[...days].map(([date, sessions]) => (
        <Day
          key={date}
          title={format(parseISO(date), 'MMM d')}
          sessions={sessions}
        />
      ))}
      {status === 'CanLoadMore' && (
        <Button
          label={`Earlier sessions · ${results.length} loaded`}
          variant="outline"
          size="sm"
          onPress={() => loadMore(PAGE)}
        />
      )}
      {status === 'LoadingMore' && (
        <Text className="text-center text-[12px] text-muted-foreground">
          Loading…
        </Text>
      )}
    </View>
  )
}

function Day({
  title,
  sessions,
  empty,
}: {
  title: string
  sessions: Array<Session>
  empty?: string
}) {
  return (
    <View>
      <Text className="mb-2 font-sans-semibold text-[13px] text-muted-foreground">
        {title}
      </Text>
      {sessions.length ? (
        sessions.map((session, i) => (
          <Entry
            key={session._id}
            session={session}
            last={i === sessions.length - 1}
          />
        ))
      ) : (
        <Text className="text-[13px] text-muted-foreground">{empty}</Text>
      )}
    </View>
  )
}

function Entry({ session, last }: { session: Session; last: boolean }) {
  const theme = useTheme()
  const end = session.endedAt ?? session.startedAt + session.focusedMs
  const finished = session.outcome === 'completed'
  return (
    <View
      accessible
      className="flex-row gap-3 pb-3"
      accessibilityLabel={`${timeOf(session, session.startedAt)} to ${timeOf(session, end)}, ${hoursAndMinutes(session.focusedMs / 60_000)}${session.taskTitle ? `, ${session.taskTitle}` : ''}`}
    >
      {!last && (
        <View
          className="absolute bottom-0 left-[12px] top-7 w-px"
          style={{ backgroundColor: `${theme.primary}66` }}
        />
      )}
      <Svg width={24} height={24} viewBox="0 0 24 24">
        <Circle cx={12} cy={12} r={12} fill={`${theme.primary}24`} />
        <Circle
          cx={12}
          cy={13}
          r={5.5}
          fill={finished ? theme.primary : 'none'}
          stroke={theme.primary}
          strokeWidth={1.5}
        />
        <Path
          d="M12 7.5 L10 6 M12 7.5 L14 6"
          stroke={theme.primary}
          strokeWidth={1.5}
          strokeLinecap="round"
        />
      </Svg>
      <View className="min-w-0 flex-1 pt-0.5">
        <View className="flex-row items-baseline justify-between gap-3">
          <Text
            className="text-[13px] text-muted-foreground"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {timeOf(session, session.startedAt)} – {timeOf(session, end)}
          </Text>
          <Text
            className="text-[13px] text-muted-foreground"
            style={{ fontVariant: ['tabular-nums'] }}
          >
            {hoursAndMinutes(session.focusedMs / 60_000)}
          </Text>
        </View>
        {session.taskTitle && (
          <Text numberOfLines={1} className="text-[12px] text-foreground">
            {session.taskTitle}
          </Text>
        )}
      </View>
    </View>
  )
}
