import { router } from 'expo-router'
import { View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { CATEGORIES, CATEGORY_META } from '@/components/habits/habit-helpers'
import type { Category } from '@/components/habits/habit-helpers'
import {
  Button,
  Field,
  Caption,
  Segmented,
  SheetBody,
  SheetTitle,
} from '@/components/ui'
import { useLocalMutation } from '@/state/hooks'
import { showToast } from '@/state/ui'
import { useTheme } from '@/lib/theme'

export default function NewHabit() {
  const theme = useTheme()
  const createHabit = useLocalMutation('createHabit')
  const form$ = useObservable({
    title: '',
    description: '',
    category: 'productivity' as Category,
    frequency: 'daily' as 'daily' | 'weekly',
    goal: 'build' as 'build' | 'break',
  })
  const title = useValue(form$.title)
  const breaking = useValue(form$.goal) === 'break'

  const save = () => {
    const form = form$.peek()
    createHabit({
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      category: form.category,
      frequency: form.frequency,
      goal: form.goal,
    })
      .then(() => {
        router.back()
        showToast(
          form.goal === 'break'
            ? 'Habit to break added. Every clean day counts.'
            : 'Habit created. Day one starts now.',
        )
      })
      .catch((error: Error) => showToast(error.message, 'error'))
  }

  return (
    <SheetBody>
      <SheetTitle
        eyebrow="New habit"
        title={breaking ? 'Break a habit' : 'Build a new habit'}
        subtitle={
          breaking
            ? 'Every day without a slip counts. Log the slips, learn the triggers.'
            : 'Small daily actions compound into extraordinary results.'
        }
      />
      <Segmented
        value$={form$.goal}
        options={[
          { value: 'build', label: 'Build it' },
          { value: 'break', label: 'Break it' },
        ]}
      />
      <Field
        value$={form$.title}
        label={
          breaking ? 'What do you want to stop?' : 'What do you want to build?'
        }
        placeholder={breaking ? 'Scrolling in bed' : 'Meditate for 10 minutes'}
        autoFocus
      />
      <Field
        value$={form$.description}
        label={
          breaking
            ? 'What do you want instead? (optional)'
            : 'Why does this matter? (optional)'
        }
        placeholder={
          breaking
            ? 'Reading before sleep…'
            : 'Clarity and calm to start the day…'
        }
        multiline
        className="min-h-16"
        textAlignVertical="top"
      />
      <View className="gap-3">
        <Caption className="uppercase tracking-widest">Category</Caption>
        <Segmented
          value$={form$.category}
          options={CATEGORIES.map((category) => ({
            value: category,
            label: CATEGORY_META[category].label,
            color: theme.categories[category],
          }))}
        />
      </View>
      {/* A habit to break is read day by day; there is no weekly version. */}
      {!breaking && (
        <View className="gap-3">
          <Caption className="uppercase tracking-widest">Frequency</Caption>
          <Segmented
            value$={form$.frequency}
            options={[
              { value: 'daily', label: 'Daily' },
              { value: 'weekly', label: 'Weekly' },
            ]}
          />
        </View>
      )}
      <Button
        label={breaking ? 'Start breaking it' : 'Start building'}
        disabled={!title.trim()}
        onPress={save}
      />
    </SheetBody>
  )
}
