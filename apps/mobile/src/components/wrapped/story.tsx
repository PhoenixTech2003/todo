import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { FlatList, Linking, Pressable, View, useWindowDimensions } from 'react-native'
import { useAudioPlayer } from 'expo-audio'
import { createMMKV } from 'react-native-mmkv'
import { StatusBar } from 'expo-status-bar'
import * as Haptics from 'expo-haptics'
import { Music, Volume2, VolumeX, X } from 'lucide-react-native'
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TONES } from '@todo/backend/convex/wrapped/cards'
import { useWrapTrack } from '@todo/backend/music'
import type { Card } from '@todo/backend/convex/wrapped/cards'
import { Text } from '@/components/typography'
import { CARD_PADDING, StoryCard } from './story-card'

/** How long a card shows before the story moves on by itself. */
const CARD_MS = 6500
/** Room above a card's content for the progress bars and close button. */
const HEADER = 72
const VOLUME = 0.5
const store = createMMKV({ id: 'todo-wrapped' })

/**
 * The story: swipe between cards, tap the right two thirds for the next
 * one and the left third for the one before, hold to pause.
 */
export function Story({
  cards,
  seed,
  onClose,
}: {
  cards: Array<Card>
  /** Picks the wrap's song, the same one on every device. */
  seed: string
  onClose: () => void
}) {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const list = useRef<FlatList<Card>>(null)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const held = useRef(false)
  const reduce = useReducedMotion()
  const progress = useSharedValue(0)
  const ink = TONES[cards[index].tone].foreground
  const track = useWrapTrack(seed)
  const player = useAudioPlayer(null)
  const [muted, setMuted] = useState(() => store.getBoolean('muted') ?? false)
  const toggleMuted = () => {
    store.set('muted', !muted)
    setMuted(!muted)
  }

  useEffect(() => {
    if (!track) return
    player.replace({ uri: track.audio })
    // expo-audio's player is configured through its properties.
    /* eslint-disable react-hooks/immutability */
    player.loop = true
    player.volume = VOLUME
    /* eslint-enable react-hooks/immutability */
  }, [player, track])
  useEffect(() => {
    if (!track) return
    if (paused || muted) player.pause()
    else player.play()
  }, [player, track, paused, muted])

  const go = (next: number) => {
    if (next >= cards.length) return onClose()
    if (next < 0) return
    progress.set(0)
    setIndex(next)
    list.current?.scrollToIndex({ index: next, animated: true })
  }
  const onRunOut = useEffectEvent(() => go(index + 1))

  // Each card runs its bar, then the story moves on; a pause keeps its place.
  useEffect(() => {
    if (reduce) return
    if (paused) return cancelAnimation(progress)
    const remaining = CARD_MS * (1 - progress.get())
    progress.set(withTiming(1, { duration: remaining, easing: Easing.linear }))
    const timer = setTimeout(onRunOut, remaining)
    return () => {
      clearTimeout(timer)
      cancelAnimation(progress)
    }
  }, [index, paused, reduce, progress])

  const running = useAnimatedStyle(() => ({
    width: `${(reduce ? 1 : progress.value) * 100}%`,
  }))

  return (
    <View className="flex-1" style={{ backgroundColor: TONES[cards[index].tone].background }}>
      {/* Light ink sits on the dark tones. */}
      <StatusBar style={ink.startsWith('#F') ? 'light' : 'dark'} />
      <FlatList
        ref={list}
        data={cards}
        keyExtractor={(card) => card.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(event) => {
          const next = Math.round(event.nativeEvent.contentOffset.x / width)
          if (next === index) return
          progress.set(0)
          setIndex(next)
        }}
        renderItem={({ item }) => {
          const tone = TONES[item.tone]
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Tap for the next card, or on the left for the one before"
              onPress={(event) => go(event.nativeEvent.locationX < width / 3 ? index - 1 : index + 1)}
              onLongPress={() => {
                held.current = true
                void Haptics.selectionAsync()
                setPaused(true)
              }}
              onPressOut={() => {
                if (!held.current) return
                held.current = false
                setPaused(false)
              }}
              delayLongPress={220}
              style={{
                width,
                height,
                backgroundColor: tone.background,
                paddingTop: insets.top + HEADER,
                paddingBottom: insets.bottom + 40,
                paddingHorizontal: CARD_PADDING,
              }}
            >
              <StoryCard card={item} />
            </Pressable>
          )
        }}
      />
      <View
        pointerEvents="box-none"
        className="absolute left-0 right-0"
        style={{ top: insets.top + 10, paddingHorizontal: 16 }}
      >
        <View className="flex-row" style={{ gap: 4 }}>
          {cards.map((card, i) => (
            <View
              key={card.id}
              className="h-[3px] flex-1 overflow-hidden rounded-full"
            >
              <View className="absolute inset-0" style={{ backgroundColor: ink, opacity: 0.25 }} />
              <Animated.View
                className="h-full rounded-full"
                style={[
                  { backgroundColor: ink },
                  i === index ? running : { width: i < index ? '100%' : '0%' },
                ]}
              />
            </View>
          ))}
        </View>
        <View className="mt-3 flex-row items-center" style={{ gap: 8 }}>
          <Text
            numberOfLines={1}
            className="flex-1 font-sans-semibold"
            style={{ color: ink, fontSize: 15, opacity: 0.85 }}
          >
            {cards[index].kicker}
          </Text>
          <Text style={{ color: ink, fontSize: 13, opacity: 0.6 }}>
            {paused ? 'Paused' : `${index + 1} of ${cards.length}`}
          </Text>
          {track ? (
            <Pressable
              onPress={toggleMuted}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={muted ? 'Play the music' : 'Mute the music'}
              accessibilityState={{ selected: muted }}
              className="size-10 items-center justify-center rounded-full active:opacity-60"
            >
              {muted ? <VolumeX size={20} color={ink} /> : <Volume2 size={20} color={ink} />}
            </Pressable>
          ) : null}
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close"
            className="size-10 items-center justify-center rounded-full active:opacity-60"
          >
            <X size={22} color={ink} />
          </Pressable>
        </View>
      </View>
      {track ? (
        <Pressable
          onPress={() => void Linking.openURL(track.page)}
          accessibilityRole="link"
          accessibilityLabel={`${track.title} by ${track.artist}, on Jamendo`}
          className="absolute flex-row items-center active:opacity-60"
          style={{ left: CARD_PADDING, right: CARD_PADDING, bottom: insets.bottom + 12, gap: 6 }}
        >
          <Music size={13} color={ink} style={{ opacity: 0.6 }} />
          <Text numberOfLines={1} className="flex-1" style={{ color: ink, fontSize: 12, opacity: 0.6 }}>
            {track.title} by {track.artist} · on Jamendo
          </Text>
        </Pressable>
      ) : null}
    </View>
  )
}
