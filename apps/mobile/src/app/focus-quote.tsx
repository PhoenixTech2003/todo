import { useMutation, useQuery } from 'convex/react'
import { router, useLocalSearchParams } from 'expo-router'
import { Trash2 } from 'lucide-react-native'
import { Switch, View } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { api } from '@todo/backend/convex/_generated/api'
import type { Id } from '@todo/backend/convex/_generated/dataModel'
import type { Priority } from '@todo/backend/convex/planner/validators'
import { Text } from '@/components/typography'
import {
  Button,
  Caption,
  Field,
  Segmented,
  SheetBody,
  SheetTitle,
} from '@/components/ui'
import { useTheme } from '@/lib/theme'
import { showToast } from '@/state/ui'

/** Adds a quote, or edits the one `id` names. */
export default function EditQuote() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const quotes = useQuery(api.quotes.queries.list)
  const quote = quotes?.find((q) => q._id === id)
  // Wait for the quote being edited, so the form starts from it.
  if (id && !quote) return <SheetBody>{null}</SheetBody>
  return <QuoteForm key={quote?._id} quote={quote} />
}

function QuoteForm({
  quote,
}: {
  quote?: {
    _id: Id<'quotes'>
    text: string
    author?: string
    priority: Priority
    favourite: boolean
  }
}) {
  const theme = useTheme()
  const create = useMutation(api.quotes.mutations.create)
  const update = useMutation(api.quotes.mutations.update)
  const remove = useMutation(api.quotes.mutations.remove)
  const form$ = useObservable({
    text: quote?.text ?? '',
    author: quote?.author ?? '',
    priority: quote?.priority ?? ('none' as Priority),
    favourite: quote?.favourite ?? false,
  })
  const text = useValue(form$.text)
  const favourite = useValue(form$.favourite)
  const fail = (error: Error) => showToast(error.message, 'error')
  const done = () => router.back()

  const save = () => {
    const fields = form$.peek()
    if (!fields.text.trim()) return
    ;(quote ? update({ quoteId: quote._id, ...fields }) : create(fields))
      .then(done)
      .catch(fail)
  }

  return (
    <SheetBody>
      <SheetTitle
        eyebrow="Break quote"
        title={quote ? 'Edit quote' : 'New quote'}
        subtitle="Shown on your breaks"
      />
      <Field
        value$={form$.text}
        label="Quote"
        placeholder="Words to read while you rest"
        multiline
        autoFocus={!quote}
      />
      <Field
        value$={form$.author}
        label="Author or source"
        placeholder="Optional"
      />
      <View className="gap-3">
        <Caption className="uppercase tracking-widest">Priority</Caption>
        <Segmented
          value$={form$.priority}
          options={[
            { value: 'none', label: 'None' },
            { value: 'low', label: 'Low', color: theme.low },
            { value: 'medium', label: 'Medium', color: theme.medium },
            { value: 'high', label: 'High', color: theme.destructive },
          ]}
        />
      </View>
      <View className="min-h-12 flex-row items-center justify-between gap-4">
        <Text className="flex-1 text-[14px] text-foreground">Favourite</Text>
        <Switch
          accessibilityLabel="Favourite"
          value={favourite}
          onValueChange={(value) => form$.favourite.set(value)}
          trackColor={{ true: theme.primary }}
        />
      </View>
      <Button
        label={quote ? 'Save changes' : 'Add quote'}
        disabled={!text.trim()}
        onPress={save}
      />
      {quote ? (
        <Button
          label="Delete quote"
          icon={Trash2}
          variant="ghost"
          onPress={() =>
            remove({ quoteId: quote._id }).then(done).catch(fail)
          }
        />
      ) : null}
    </SheetBody>
  )
}
