import { addDays, format, parse } from 'date-fns'
import { router, useLocalSearchParams } from 'expo-router'
import { BellOff, CalendarDays } from 'lucide-react-native'
import { View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import {
  SILENCE_PRESETS,
  SILENCE_UNITS,
  isSilenced,
  previewSilence,
} from '@todo/backend/convex/todos/silence'
import type {
  SilenceLength,
  SilenceUnit,
} from '@todo/backend/convex/todos/silence'
import { Picker } from '@/components/date-fields'
import { Text } from '@/components/typography'
import {
  Button,
  Caption,
  Choice,
  Field,
  Segmented,
  SheetBody,
  SheetTitle,
} from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useReplica } from '@/state/provider'
import { showToast } from '@/state/ui'

type Kind = SilenceLength['kind']

/** How long to silence a repeating todo for. */
export default function SilenceSheet() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const theme = useTheme()
  const todo = useLocalQuery('getTodo', { todoId: id })
  const silenceTodo = useLocalMutation('silenceTodo')
  const now = useValue(useReplica().clock$)
  const silenced = !!todo && isSilenced(todo, now)
  const until = silenced ? todo.silence.until : undefined

  const kind$ = useObservable<Kind>(
    silenced ? (until ? 'until' : 'always') : 'for',
  )
  const amount$ = useObservable('1')
  const unit$ = useObservable<SilenceUnit>('weeks')
  const count$ = useObservable('1')
  const date$ = useObservable(
    until ?? format(addDays(new Date(), 7), 'yyyy-MM-dd'),
  )
  const kind = useValue(kind$)
  const amount = useValue(amount$)
  const unit = useValue(unit$)
  const count = useValue(count$)
  const date = useValue(date$)

  if (!todo)
    return (
      <SheetBody>
        <SheetTitle
          eyebrow="Silence"
          title="This todo is gone"
          subtitle="It may have been deleted on another device."
        />
      </SheetBody>
    )

  const length: SilenceLength =
    kind === 'for'
      ? { kind, amount: Number(amount), unit }
      : kind === 'times'
        ? { kind, count: Number(count) }
        : kind === 'until'
          ? { kind, date }
          : { kind }
  const preview = previewSilence(todo, length, now)
  const day = parse(date, 'yyyy-MM-dd', new Date())

  const save = () =>
    silenceTodo({ todoId: todo._id, length })
      .then(() => {
        router.back()
        showToast(preview.text)
      })
      .catch((error: Error) => showToast(error.message, 'error'))

  return (
    <SheetBody>
      <SheetTitle
        eyebrow={silenced ? 'Change silence' : 'Silence'}
        title={todo.title}
        subtitle="Not due and no reminders until the silence is over. It then returns on the next date of its pattern."
      />
      <View className="flex-row flex-wrap gap-2">
        {SILENCE_PRESETS.map((preset) => (
          <Choice
            key={preset.label}
            label={preset.label}
            active={JSON.stringify(preset.length) === JSON.stringify(length)}
            onPress={() => {
              if (preset.length.kind !== 'for') return
              kind$.set('for')
              amount$.set(String(preset.length.amount))
              unit$.set(preset.length.unit)
            }}
          />
        ))}
      </View>
      <View className="gap-3">
        <Caption className="uppercase tracking-widest">How long</Caption>
        <Segmented
          value$={kind$}
          options={[
            { value: 'for', label: 'For a while' },
            { value: 'until', label: 'Until a date' },
            { value: 'times', label: 'Next times due' },
            { value: 'always', label: 'Until I resume' },
          ]}
        />
      </View>
      {kind === 'for' ? (
        <View className="gap-3">
          <Field
            value$={amount$}
            label="How many"
            keyboardType="number-pad"
            maxLength={3}
            selectTextOnFocus
          />
          <Segmented
            value$={unit$}
            options={SILENCE_UNITS.map((option) => ({
              value: option.unit,
              label: option.label,
            }))}
          />
        </View>
      ) : null}
      {kind === 'times' ? (
        <Field
          value$={count$}
          label="How many times it would be due"
          keyboardType="number-pad"
          maxLength={3}
          selectTextOnFocus
        />
      ) : null}
      {kind === 'until' ? (
        <View className="flex-row">
          <Picker
            mode="date"
            value={day}
            onPick={(picked) => date$.set(format(picked, 'yyyy-MM-dd'))}
          >
            <CalendarDays size={15} color={theme.mutedForeground} />
            <Text className="font-sans-medium text-[13px] text-foreground">
              {format(day, 'EEE d MMM yyyy')}
            </Text>
          </Picker>
        </View>
      ) : null}
      <Text
        accessibilityLiveRegion="polite"
        className="text-[15px] leading-6"
        style={{ color: preview.ok ? theme.foreground : theme.destructive }}
      >
        {preview.text}
      </Text>
      <Button
        label="Silence"
        icon={BellOff}
        disabled={!preview.ok}
        onPress={save}
      />
    </SheetBody>
  )
}
