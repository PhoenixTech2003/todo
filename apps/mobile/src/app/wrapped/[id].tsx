import { useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { useQuery } from 'convex/react'
import { api } from '@todo/backend/convex/_generated/api'
import { TONES, storyCards } from '@todo/backend/convex/wrapped/cards'
import { Story } from '@/components/wrapped/story'
import { usePreview } from '@/components/wrapped/use-wraps'

/** One wrap's story. `week`, `month` and `year` are the ones in progress, so far. */
export default function WrapStory() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const live = id === 'week' || id === 'month' || id === 'year'
  const preview = usePreview(live ? id : 'skip')
  const saved = useQuery(api.wrapped.queries.get, live ? 'skip' : { wrapId: id })
  const wrap = live ? preview : saved
  const close = () => (router.canGoBack() ? router.back() : router.replace('/wrapped'))

  useEffect(() => {
    if (wrap === null) close()
  }, [wrap])

  if (!wrap)
    return (
      <View
        className="flex-1 items-center justify-center"
        style={{ backgroundColor: TONES.ember.background }}
      >
        <ActivityIndicator color={TONES.ember.foreground} />
      </View>
    )
  return (
    <Story
      cards={storyCards(wrap, live)}
      seed={`${wrap.period}-${wrap.start}`}
      onClose={close}
    />
  )
}
