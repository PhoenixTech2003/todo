import { Text } from '@/components/typography'
import { useObservable, useValue } from '@legendapp/state/react'
import { useQuery } from 'convex/react'
import { addMonths, addWeeks, addYears, format, parseISO } from 'date-fns'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Timer } from 'lucide-react-native'
import { View } from 'react-native'
import { api } from '@todo/backend/convex/_generated/api'
import { hoursAndMinutes } from '@todo/backend/convex/pomodoro/timer'
import { rangeLabel } from '@todo/backend/convex/wrapped/cards'
import type { Period } from '@todo/backend/convex/wrapped/validators'
import type { ReactNode } from 'react'
import { useFocus } from '@/components/focus/use-focus'
import { FocusTimeline, TodayCards } from '@/components/focus/focus-record'
import { EmptyState, IconButton, Screen, Segmented } from '@/components/ui'
import { useTheme } from '@/lib/theme'

const STEP = { week: addWeeks, month: addMonths, year: addYears }
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** Where the focus time went, for any week, month or year. */
export default function FocusStats() {
  const { today } = useFocus()
  const period$ = useObservable<Period>('week')
  const period = useValue(period$)
  const [date, setDate] = useState<string>()
  const at = date ?? today
  const result = useQuery(api.pomodoro.queries.stats, { period, date: at })
  const stats = result?.stats
  const step = (by: number) =>
    setDate(format(STEP[period](parseISO(at), by), 'yyyy-MM-dd'))
  const bars =
    stats &&
    (period === 'year'
      ? Array.from({ length: 12 }, (_, month) => ({
          label: format(new Date(2000, month, 1), 'MMMMM'),
          value: stats.days
            .filter((d) => parseISO(d.date).getMonth() === month)
            .reduce((sum, d) => sum + d.minutes, 0),
        }))
      : stats.days.map((d, i) => ({
          label:
            period === 'week'
              ? WEEKDAYS[i]
              : i % 5 === 0
                ? format(parseISO(d.date), 'd')
                : '',
          value: d.minutes,
        })))
  const change = stats ? Math.round(stats.minutes - stats.minutesPrev) : 0
  return (
    <Screen back title="Focus statistics">
      <View className="gap-5 pb-10">
        <TodayCards today={today} />
        <Segmented
          value$={period$}
          options={[
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
            { value: 'year', label: 'Year' },
          ]}
        />
        <View className="flex-row items-center justify-between">
          <IconButton icon={ChevronLeft} label="Earlier" onPress={() => step(-1)} />
          <Text className="font-sans-semibold text-[14px] text-foreground">
            {result ? rangeLabel({ period, ...result }) : '…'}
          </Text>
          <IconButton
            icon={ChevronRight}
            label="Later"
            disabled={!!result && result.end >= today}
            onPress={() => step(1)}
          />
        </View>
        {stats && bars ? (
          stats.minutes ? (
            <>
              <View className="flex-row flex-wrap gap-3">
                <Tile
                  label="Focus time"
                  value={hoursAndMinutes(stats.minutes)}
                  hint={
                    stats.minutesPrev
                      ? `${change >= 0 ? '+' : '−'}${hoursAndMinutes(Math.abs(change))} on last ${period}`
                      : undefined
                  }
                />
                <Tile
                  label="Pomodoros"
                  value={String(stats.pomos)}
                  hint={stats.stopped ? `${stats.stopped} cut short` : 'None cut short'}
                />
                <Tile
                  label="Active days"
                  value={String(stats.activeDays)}
                  hint={stats.streak > 1 ? `${stats.streak} in a row` : undefined}
                />
                <Tile
                  label="First 3 hours"
                  value={stats.deepDays ? `${stats.deepHit} of ${stats.deepDays}` : '–'}
                  hint={stats.deepDays ? 'Days that hit the goal' : 'None tracked'}
                />
              </View>
              <Section title="Over time">
                <Bars items={bars} />
              </Section>
              <Section title="By hour started">
                <Bars
                  items={stats.byHour.map((value, hour) => ({
                    label: hour % 6 === 0 ? String(hour) : '',
                    value,
                  }))}
                />
              </Section>
              <Section title="By weekday">
                <Bars
                  items={stats.byWeekday.map((value, day) => ({
                    label: WEEKDAYS[day],
                    value,
                  }))}
                />
              </Section>
              <Section title="Tasks">
                <Ranked
                  rows={[
                    ...stats.tasks.map((t) => ({
                      title: t.title,
                      minutes: t.minutes,
                      detail: `${t.pomos} ${t.pomos === 1 ? 'pomo' : 'pomos'}`,
                    })),
                    ...(stats.unassignedMinutes
                      ? [{ title: 'No task', minutes: stats.unassignedMinutes }]
                      : []),
                  ]}
                />
              </Section>
              {stats.lists.length > 0 && (
                <Section title="Lists">
                  <Ranked rows={stats.lists} />
                </Section>
              )}
            </>
          ) : (
            <EmptyState
              icon={Timer}
              title="No focus time here yet"
              body="Start a pomodoro and it will show up."
            />
          )
        ) : null}
        <Section title="Focus record">
          <FocusTimeline today={today} />
        </Section>
      </View>
    </Screen>
  )
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <View className="min-w-[45%] flex-1 rounded-[18px] border border-hairline bg-card p-4">
      <Text className="text-[12px] text-muted-foreground">{label}</Text>
      <Text className="mt-1 font-sans-bold text-[24px] tracking-tight text-foreground">
        {value}
      </Text>
      {hint && <Text className="mt-1 text-[11px] text-muted-foreground">{hint}</Text>}
    </View>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="rounded-[24px] border border-hairline bg-card p-5">
      <Text className="mb-4 font-sans-semibold text-[14px] text-foreground">{title}</Text>
      {children}
    </View>
  )
}

function Bars({ items }: { items: Array<{ label: string; value: number }> }) {
  const theme = useTheme()
  const top = Math.max(...items.map((i) => i.value), 1)
  return (
    <View className="h-28 flex-row items-end gap-[2px]">
      {items.map((item, i) => (
        <View key={i} className="h-full min-w-0 flex-1 items-center justify-end gap-1">
          <View
            className="w-full rounded-sm"
            style={{
              height: `${(item.value / top) * 82}%`,
              minHeight: item.value ? 3 : 0,
              backgroundColor: theme.primary,
              opacity: item.value === top ? 1 : 0.5,
            }}
          />
          <Text numberOfLines={1} className="h-3 text-[9px] leading-3 text-muted-foreground">
            {item.label}
          </Text>
        </View>
      ))}
    </View>
  )
}

function Ranked({
  rows,
}: {
  rows: Array<{ title: string; minutes: number; detail?: string }>
}) {
  const theme = useTheme()
  const top = Math.max(...rows.map((r) => r.minutes), 1)
  return (
    <View className="gap-3">
      {rows.map((row, i) => (
        <View key={i} className="gap-1">
          <View className="flex-row items-baseline justify-between gap-3">
            <Text numberOfLines={1} className="flex-1 text-[14px] text-foreground">
              {row.title}
            </Text>
            <Text className="text-[12px] text-muted-foreground">
              {hoursAndMinutes(row.minutes)}
              {row.detail ? ` · ${row.detail}` : ''}
            </Text>
          </View>
          <View className="h-1.5 rounded-full" style={{ backgroundColor: theme.sunken }}>
            <View
              className="h-full rounded-full"
              style={{
                width: `${(row.minutes / top) * 100}%`,
                backgroundColor: theme.primary,
              }}
            />
          </View>
        </View>
      ))}
    </View>
  )
}
