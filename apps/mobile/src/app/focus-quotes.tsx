import { Text } from '@/components/typography'
import { useMutation, useQuery } from 'convex/react'
import { router } from 'expo-router'
import { Plus, Quote, Star } from 'lucide-react-native'
import { Pressable, Switch, View } from 'react-native'
import { api } from '@todo/backend/convex/_generated/api'
import { useFocus } from '@/components/focus/use-focus'
import { Button, EmptyState, IconButton, Screen } from '@/components/ui'
import { priorityColor, useTheme } from '@/lib/theme'
import { showToast } from '@/state/ui'

const fail = (error: Error) => showToast(error.message, 'error')

/** The quotes a break shows, and whether breaks show them. */
export default function FocusQuotes() {
  const theme = useTheme()
  const { settings } = useFocus()
  const quotes = useQuery(api.quotes.queries.list)
  const saveSettings = useMutation(api.pomodoro.mutations.updateSettings)
  const update = useMutation(api.quotes.mutations.update)
  const on = settings?.quotes !== false
  const add = () => router.push('/focus-quote')
  return (
    <Screen
      back
      title="Break quotes"
      actions={
        <IconButton icon={Plus} tone="primary" label="Add a quote" onPress={add} />
      }
    >
      <View className="gap-5 pb-10">
        {settings && (
          <View className="gap-1 rounded-[22px] border border-hairline bg-card px-4 py-2">
            {[
              {
                label: 'Show a quote on each break',
                value: on,
                disabled: false,
                change: (show: boolean) => ({ ...settings, quotes: show }),
              },
              {
                label: 'Only favourites',
                value: !!settings.favouriteQuotesOnly,
                disabled: !on,
                change: (only: boolean) => ({
                  ...settings,
                  favouriteQuotesOnly: only,
                }),
              },
            ].map((row) => (
              <View
                key={row.label}
                className="min-h-12 flex-row items-center justify-between gap-4"
                style={{ opacity: row.disabled ? 0.5 : 1 }}
              >
                <Text className="flex-1 text-[14px] text-foreground">
                  {row.label}
                </Text>
                <Switch
                  accessibilityLabel={row.label}
                  value={row.value}
                  disabled={row.disabled}
                  onValueChange={(value) =>
                    void saveSettings(row.change(value)).catch(fail)
                  }
                  trackColor={{ true: theme.primary }}
                />
              </View>
            ))}
            <Text className="pb-2 text-[12px] text-muted-foreground">
              Each break picks one at random. Higher priority quotes come up
              more often.
            </Text>
          </View>
        )}

        {quotes?.length === 0 ? (
          <EmptyState
            icon={Quote}
            title="No quotes yet"
            body="Add words you want to read while you rest."
            action={<Button label="Add a quote" onPress={add} />}
          />
        ) : (
          quotes?.map((quote) => (
            <Pressable
              key={quote._id}
              accessibilityRole="button"
              accessibilityHint="Edit this quote"
              onPress={() =>
                router.push({
                  pathname: '/focus-quote',
                  params: { id: quote._id },
                })
              }
              className="flex-row items-start gap-3 overflow-hidden rounded-[18px] border border-hairline bg-card py-3 pr-2 pl-4 active:bg-muted"
            >
              <View
                className="absolute top-0 bottom-0 left-0 w-1"
                style={{
                  backgroundColor: priorityColor(theme, quote.priority),
                }}
              />
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-[15px] leading-[22px] text-foreground">
                  {quote.text}
                </Text>
                {quote.author ? (
                  <Text className="text-[12px] text-muted-foreground">
                    — {quote.author}
                  </Text>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  quote.favourite
                    ? 'Remove from favourites'
                    : 'Add to favourites'
                }
                accessibilityState={{ selected: quote.favourite }}
                hitSlop={8}
                onPress={() =>
                  void update({
                    quoteId: quote._id,
                    favourite: !quote.favourite,
                  }).catch(fail)
                }
                className="size-10 items-center justify-center rounded-xl active:opacity-60"
              >
                <Star
                  size={18}
                  color={quote.favourite ? theme.medium : theme.mutedForeground}
                  fill={quote.favourite ? theme.medium : 'transparent'}
                />
              </Pressable>
            </Pressable>
          ))
        )}
      </View>
    </Screen>
  )
}
