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
  })
  const title = useValue(form$.title)

  const save = () => {
    const form = form$.peek()
    createHabit({
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      category: form.category,
      frequency: form.frequency,
    })
      .then(() => {
        router.back()
        showToast('Habit created. Day one starts now.')
      })
      .catch((error: Error) => showToast(error.message, 'error'))
  }

  return (
    <SheetBody>
      <SheetTitle
        eyebrow="New habit"
        title="Build a new habit"
        subtitle="Small daily actions compound into extraordinary results."
      />
      <Field
        value$={form$.title}
        label="What do you want to build?"
        placeholder="Meditate for 10 minutes"
        autoFocus
      />
      <Field
        value$={form$.description}
        label="Why does this matter? (optional)"
        placeholder="Clarity and calm to start the day…"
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
      <Button label="Start building" disabled={!title.trim()} onPress={save} />
    </SheetBody>
  )
}
