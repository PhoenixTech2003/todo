import { useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Music, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import { TONES } from '@todo/backend/convex/wrapped/cards'
import { useWrapTrack } from '@todo/backend/music'
import { StoryCard } from './story-card'
import type { Card } from '@todo/backend/convex/wrapped/cards'
import { cn } from '@/lib/utils'

/** How long a card shows before the story moves on by itself. */
const CARD_MS = 6500
const SWIPE_PX = 48
const HOLD_MS = 220
const MUTED_KEY = 'wrapped-muted'
const VOLUME = 0.5

const readMuted = () => {
  try {
    return localStorage.getItem(MUTED_KEY) === 'true'
  } catch {
    return false
  }
}

/**
 * The story viewer: tap the right of a card or swipe left for the next one,
 * the left or a swipe right for the one before; hold to pause. Arrow keys
 * and Space do the same from the keyboard.
 */
export function Story({
  cards,
  label,
  seed,
  onClose,
}: {
  cards: Array<Card>
  label: string
  /** Picks the wrap's song, the same one on every device. */
  seed: string
  onClose: () => void
}) {
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState(1)
  const [paused, setPaused] = useState(false)
  const [held, setHeld] = useState(false)
  const reduced = useReducedMotion()
  const press = useRef<{ x: number; at: number } | null>(null)
  const card = cards[index]
  const tone = TONES[card.tone]
  const track = useWrapTrack(seed)
  const audio = useRef<HTMLAudioElement>(null)
  const [muted, setMuted] = useState(readMuted)
  const toggleMuted = () => {
    setMuted(!muted)
    try {
      localStorage.setItem(MUTED_KEY, String(!muted))
    } catch {
      // Not remembered; it still mutes now.
    }
  }

  // The story opens on a tap, so the browser lets the song start.
  useEffect(() => {
    const player = audio.current
    if (!player) return
    player.volume = VOLUME
    if (paused || muted) player.pause()
    else void player.play().catch(() => {})
  }, [track, paused, muted])

  const go = (step: number) => {
    const next = index + step
    if (next >= cards.length) return onClose()
    if (next < 0) return
    setDirection(step)
    setIndex(next)
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') go(1)
      else if (event.key === 'ArrowLeft') go(-1)
      else if (event.key === 'm') toggleMuted()
      else if (event.key === ' ') {
        event.preventDefault()
        setPaused((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex items-center justify-center outline-none sm:p-6"
        >
          <Dialog.Title className="sr-only">{label}</Dialog.Title>
          <div
            className="relative flex h-full w-full touch-pan-y [container-type:size] flex-col overflow-hidden px-6 pt-4 pb-8 transition-colors duration-500 select-none sm:aspect-[9/16] sm:h-[min(100%,880px)] sm:w-auto sm:rounded-[28px] sm:px-8"
            style={{ backgroundColor: tone.background, color: tone.foreground }}
            onPointerDown={(event) => {
              if ((event.target as HTMLElement).closest('button, a')) return
              press.current = { x: event.clientX, at: Date.now() }
              setHeld(true)
            }}
            onPointerUp={(event) => {
              const start = press.current
              press.current = null
              setHeld(false)
              if (!start) return
              const dx = event.clientX - start.x
              if (Math.abs(dx) > SWIPE_PX) return go(dx < 0 ? 1 : -1)
              if (Date.now() - start.at > HOLD_MS) return
              const box = event.currentTarget.getBoundingClientRect()
              go(event.clientX - box.left < box.width / 3 ? -1 : 1)
            }}
            onPointerCancel={() => {
              press.current = null
              setHeld(false)
            }}
          >
            <div className="flex gap-1" aria-hidden>
              {cards.map((c, i) => (
                <span key={c.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-current/25">
                  <span
                    key={i === index ? `run-${index}` : undefined}
                    className={cn(
                      'block h-full rounded-full bg-current',
                      i < index && 'w-full',
                      i > index && 'w-0',
                      i === index && (reduced ? 'w-full' : 'story-progress'),
                    )}
                    style={
                      i === index && !reduced
                        ? {
                            animationDuration: `${CARD_MS}ms`,
                            animationPlayState: paused || held ? 'paused' : 'running',
                          }
                        : undefined
                    }
                    onAnimationEnd={() => go(1)}
                  />
                </span>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2">
              <p className="flex-1 truncate text-[15px] font-semibold opacity-80">{card.kicker}</p>
              <span className="text-[13px] tabular-nums opacity-60">
                {index + 1} of {cards.length}
              </span>
              {track && (
                <button
                  onClick={toggleMuted}
                  aria-label={muted ? 'Play the music' : 'Mute the music'}
                  aria-pressed={muted}
                  className="flex size-9 items-center justify-center rounded-full hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-current"
                >
                  {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                </button>
              )}
              {!reduced && (
                <button
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? 'Play' : 'Pause'}
                  className="flex size-9 items-center justify-center rounded-full hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-current"
                >
                  {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
                </button>
              )}
              <Dialog.Close
                aria-label="Close"
                className="flex size-9 items-center justify-center rounded-full hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-current"
              >
                <X className="size-5" />
              </Dialog.Close>
            </div>
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <motion.div
                key={card.id}
                custom={direction}
                className="flex flex-1 flex-col"
                initial={reduced ? false : { opacity: 0, x: direction * 28 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? undefined : { opacity: 0, x: direction * -28 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                aria-live="polite"
              >
                <StoryCard card={card} />
              </motion.div>
            </AnimatePresence>
            {track && (
              <>
                <audio ref={audio} src={track.audio} loop preload="auto" />
                <a
                  href={track.page}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 flex min-w-0 items-center gap-1.5 self-start text-[12px] opacity-60 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-current"
                >
                  <Music className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">
                    {track.title} by {track.artist} · on Jamendo
                  </span>
                </a>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
