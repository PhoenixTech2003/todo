import { useState } from 'react'
import { Pressable, Switch, View } from 'react-native'
import { useMutation } from 'convex/react'
import { useObservable, useValue } from '@legendapp/state/react'
import { format, parseISO } from 'date-fns'
import { Check, ChevronDown, ChevronRight, RotateCcw, Shuffle } from 'lucide-react-native'
import { api } from '@todo/backend/convex/_generated/api'
import {
  CHALLENGES,
  GRADES,
  GROUPS,
  KINDS,
  LEVELS,
} from '@todo/backend/convex/stoic/challenges'
import type { ChallengeGroup, Grade } from '@todo/backend/convex/stoic/challenges'
import { Text } from '@/components/typography'
import { Button, Caption, Choice, Field, Screen } from '@/components/ui'
import { Skeleton } from '@/components/paging'
import { errorText, useStoic, useStoicActions } from '@/components/stoic/use-stoic'
import type { StoicDay, StoicOverview } from '@/components/stoic/use-stoic'
import { useTheme } from '@/lib/theme'
import { showToast } from '@/state/ui'

const MORNING = ['05:00', '06:00', '07:00', '08:00', '09:00']
const EVENING = ['19:00', '20:00', '21:00', '22:00', '23:00']

/** The day's Stoic challenge, its evening review, the history and the library. */
export default function StoicScreen() {
  const { today, overview } = useStoic()
  return (
    <Screen back title="Stoic challenge" subtitle={format(parseISO(today), 'EEEE, d MMMM')}>
      {!overview?.today ? (
        <View className="gap-4">
          <Skeleton width="40%" height={12} />
          <Skeleton width="100%" height={80} />
          <Skeleton width="100%" height={160} />
        </View>
      ) : (
        <View className="gap-10 pb-10">
          <Today day={overview.today} date={today} />
          <Review key={today} day={overview.today} date={today} />
          <Stats stats={overview.stats} />
          <History days={overview.history} />
          <Times settings={overview.settings} />
          <Library disabled={overview.settings?.disabled ?? []} />
        </View>
      )}
    </Screen>
  )
}

function Today({ day, date }: { day: StoicDay; date: string }) {
  const actions = useStoicActions(date)
  const theme = useTheme()
  const challenge = day.challenge
  if (!challenge) return null
  const group = GROUPS[challenge.group]
  const pending = day.status === 'pending'
  return (
    <View className="gap-4">
      <Caption className="uppercase tracking-widest">
        {group.title} · {KINDS[challenge.kind]} · {LEVELS[challenge.level]}
      </Caption>
      <Text
        className="text-[26px] font-sans-bold leading-8 tracking-[-0.6px]"
        style={{ color: pending ? theme.foreground : theme.mutedForeground }}
      >
        {challenge.text}
      </Text>
      <Text className="text-[13px] italic text-muted-foreground">{group.lesson}</Text>
      {pending ? (
        <View className="gap-2">
          <View className="flex-row gap-2">
            <Button label="Done" icon={Check} className="flex-1" onPress={actions.done} />
            <Button label="Skip" variant="outline" className="flex-1" onPress={actions.skip} />
          </View>
          <Button
            label={day.rerolled ? 'Swapped today' : 'Swap for another (1 left)'}
            icon={Shuffle}
            variant="ghost"
            disabled={day.rerolled}
            onPress={actions.reroll}
          />
        </View>
      ) : (
        <View className="flex-row items-center gap-3">
          <View className="rounded-full bg-muted px-3 py-1.5">
            <Text className="text-[13px] font-sans-semibold text-foreground">
              {day.status === 'done' ? 'Done' : 'Skipped'}
            </Text>
          </View>
          <Button label="Undo" icon={RotateCcw} variant="ghost" size="sm" onPress={actions.reopen} />
        </View>
      )}
    </View>
  )
}

/** The book's setback journal: grade the day, and write down what set you back. */
function Review({ day, date }: { day: StoicDay; date: string }) {
  const save = useMutation(api.stoic.mutations.review)
  const [grade, setGrade] = useState<Grade | null>(day.grade)
  const journal$ = useObservable(day.journal ?? '')
  const journal = useValue(journal$)
  const changed = grade !== day.grade || journal.trim() !== (day.journal ?? '')
  return (
    <View className="gap-4 rounded-[24px] border border-hairline bg-card p-5">
      <View className="gap-1">
        <Text className="text-[17px] font-sans-semibold text-foreground">Evening review</Text>
        <Text className="text-[13px] leading-5 text-muted-foreground">
          How calmly, and how cleverly, did you meet today’s setbacks? Staying calm earns a B; welcoming them
          earns an A.
        </Text>
      </View>
      <View className="flex-row gap-2">
        {GRADES.map((g) => (
          <Choice
            key={g}
            label={g}
            active={grade === g}
            className="flex-1 px-0"
            accessibilityLabel={`Grade ${g}`}
            onPress={() => setGrade(grade === g ? null : g)}
          />
        ))}
      </View>
      <Field
        value$={journal$}
        label="Setback journal"
        placeholder="What set you back today, where did it come from, and how did you respond?"
        multiline
      />
      <Button
        label={day.reviewed && !changed ? 'Saved' : 'Save review'}
        disabled={day.reviewed && !changed}
        onPress={() =>
          save({ date, journal, ...(grade && { grade }) })
            .then(() => showToast('Review saved'))
            .catch((error: Error) => showToast(errorText(error), 'error'))
        }
      />
    </View>
  )
}

function Stats({ stats }: { stats: StoicOverview['stats'] }) {
  const items = [
    { label: 'Streak', value: `${stats.streak}d` },
    { label: 'Done (60d)', value: String(stats.done) },
    { label: 'Average', value: stats.average ?? '–' },
    { label: 'Left in round', value: String(stats.left) },
  ]
  return (
    <View className="flex-row flex-wrap gap-2">
      {items.map((item) => (
        <View
          key={item.label}
          className="min-w-[46%] flex-1 gap-1 rounded-2xl border border-hairline bg-card px-4 py-3"
        >
          <Caption className="uppercase tracking-widest">{item.label}</Caption>
          <Text className="text-[22px] font-sans-bold text-foreground">{item.value}</Text>
        </View>
      ))}
    </View>
  )
}

function History({ days }: { days: StoicOverview['history'] }) {
  if (!days.length) return null
  return (
    <View className="gap-3">
      <Text className="text-[17px] font-sans-semibold text-foreground">Past tests</Text>
      <View className="overflow-hidden rounded-[24px] border border-hairline bg-card">
        {days.map((day, i) => (
          <View
            key={day.date}
            className={`flex-row gap-3 px-4 py-3 ${i ? 'border-t border-hairline' : ''}`}
          >
            <View className="w-16">
              <Text className="text-[12px] text-muted-foreground">
                {format(parseISO(day.date), 'EEE d MMM')}
              </Text>
            </View>
            <View className="min-w-0 flex-1 gap-1">
              <Text
                className="text-[14px] text-foreground"
                style={day.status === 'skipped' ? { textDecorationLine: 'line-through' } : undefined}
              >
                {day.challenge?.text ?? 'A challenge that was removed'}
              </Text>
              <Text className="text-[12px] text-muted-foreground">
                {day.status === 'done' ? 'Done' : day.status === 'skipped' ? 'Skipped' : 'Missed'}
                {day.journal ? ` · ${day.journal}` : ''}
              </Text>
            </View>
            <Text className="w-5 text-right text-[15px] font-sans-bold text-foreground">
              {day.grade ?? ''}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

function Times({ settings }: { settings: StoicOverview['settings'] }) {
  const save = useMutation(api.stoic.mutations.saveTimes)
  const row = (key: 'morning' | 'evening', label: string, presets: Array<string>) => {
    const current = settings?.[key]
    // A time set elsewhere, such as by an agent, still shows as chosen.
    const options = current && !presets.includes(current) ? [...presets, current].sort() : presets
    return (
      <View className="gap-3">
        <Caption className="uppercase tracking-widest">{label}</Caption>
        <View className="flex-row flex-wrap gap-2">
          {options.map((time) => (
            <Choice
              key={time}
              label={time}
              active={time === current}
              onPress={() =>
                save({ [key]: time })
                  .then(() => showToast(`Saved: ${time}`))
                  .catch((error: Error) => showToast(errorText(error), 'error'))
              }
            />
          ))}
        </View>
      </View>
    )
  }
  return (
    <View className="gap-6">
      {row('morning', 'Challenge arrives at', MORNING)}
      {row('evening', 'Review nudge at', EVENING)}
    </View>
  )
}

/** Every challenge by lesson, each one switchable out of the draw. */
function Library({ disabled }: { disabled: Array<string> }) {
  const setEnabled = useMutation(api.stoic.mutations.setEnabled)
  const theme = useTheme()
  const [open, setOpen] = useState<ChallengeGroup | null>(null)
  const off = new Set(disabled)
  return (
    <View className="gap-3">
      <View className="gap-1">
        <Text className="text-[17px] font-sans-semibold text-foreground">Library</Text>
        <Text className="text-[13px] text-muted-foreground">
          {CHALLENGES.length - off.size} of {CHALLENGES.length} challenges are in the draw. None repeats until
          all of them have come up.
        </Text>
      </View>
      {(Object.keys(GROUPS) as Array<ChallengeGroup>).map((group) => {
        const expanded = open === group
        const Chevron = expanded ? ChevronDown : ChevronRight
        return (
          <View key={group} className="overflow-hidden rounded-[20px] border border-hairline bg-card">
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setOpen(expanded ? null : group)}
              className="min-h-14 flex-row items-center gap-3 px-4 py-3 active:bg-muted"
            >
              <View className="min-w-0 flex-1">
                <Text className="text-[15px] font-sans-semibold text-foreground">{GROUPS[group].title}</Text>
                <Text className="text-[12px] text-muted-foreground">{GROUPS[group].lesson}</Text>
              </View>
              <Chevron size={16} color={theme.mutedForeground} />
            </Pressable>
            {expanded &&
              CHALLENGES.filter((c) => c.group === group).map((c) => (
                <View key={c.id} className="flex-row items-center gap-3 border-t border-hairline px-4 py-3">
                  <View className="min-w-0 flex-1 gap-0.5">
                    <Text
                      className="text-[14px]"
                      style={{ color: off.has(c.id) ? theme.mutedForeground : theme.foreground }}
                    >
                      {c.text}
                    </Text>
                    <Text className="text-[12px] text-muted-foreground">
                      {KINDS[c.kind]} · {LEVELS[c.level]}
                    </Text>
                  </View>
                  <Switch
                    accessibilityLabel={off.has(c.id) ? 'Add to the draw' : 'Leave out of the draw'}
                    value={!off.has(c.id)}
                    trackColor={{ true: theme.primary }}
                    onValueChange={(enabled) =>
                      void setEnabled({ challengeId: c.id, enabled }).catch((error: Error) =>
                        showToast(errorText(error), 'error'),
                      )
                    }
                  />
                </View>
              ))}
          </View>
        )
      })}
    </View>
  )
}
