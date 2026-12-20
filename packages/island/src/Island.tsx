import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { format } from 'date-fns'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Flag,
  LocateFixed,
  Minus,
  Mouse,
  Plus,
  ScrollText,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useIslandSettings } from './CharacterPicker'
import { Progress } from './Progress'
import { taskProgress, taskXP, type Stage } from './progression'
import { landmarks, type Place } from './landmarks'
import { islandSound } from './sound'
import { gardenSummary } from './garden'
import { islandTime } from './time'
import { reflections } from './agora'
import { mountIsland } from './scene'
import './island.css'

function useIslandClock() {
  const [time, setTime] = useState(() => islandTime(new Date()))
  useEffect(() => {
    let pending: number
    function refresh() {
      window.clearTimeout(pending)
      setTime(islandTime(new Date()))
      pending = window.setTimeout(refresh, 60000 - (Date.now() % 60000))
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(pending)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return time
}

export type Quest = {
  _id: string
  title: string
  status: 'completed' | 'pending' | 'overdue'
  priority?: 'high' | 'medium' | 'low' | 'none'
}

type IslandProps = {
  day: Date
  quests: Quest[]
  completed: number
  add: (title: string) => Promise<unknown>
  toggle: (quest: Quest) => Promise<unknown>
  open?: (id: string) => void
  stages?: Stage[]
  returnHome?: () => void
  expanded?: boolean
  destination?: Place
  visit?: (path: Place['path']) => void
  intro?: ReactNode
  actions: ReactNode
  timer: ReactNode
}

export function Island({
  day,
  quests,
  completed,
  add,
  toggle,
  open,
  actions,
  intro,
  timer,
  stages = [],
  returnHome,
  expanded,
  destination: currentPlace,
  visit,
}: IslandProps) {
  const { character, muted, update } = useIslandSettings()
  const time = useIslandClock()
  const [reflection, setReflection] = useState(0)
  const interactions: Record<Place['path'], string> = {
    '/dashboard': 'Tap to dip the quill',
    '/inbox': 'Tap the mailbox',
    '/today': '',
    '/calendar': time.label + ' · Ring the bell',
    '/focus': time.daylight ? 'Ring the singing bowl' : 'Stoke the fire',
    '/stoic': reflections[reflection],
    '/habits': 'Water the garden',
  }
  const [tour, setTour] = useState<Place>()
  const destination = currentPlace ?? tour
  const board = destination?.path === '/today'
  const active = !destination
  const canvas = useRef<HTMLCanvasElement>(null)
  const sky = useRef<HTMLCanvasElement>(null)
  const pins = useRef<HTMLDivElement>(null)
  const onVisit = useRef(visit)
  onVisit.current = visit
  function enter(place: Place) {
    if (onVisit.current) onVisit.current(place.path)
    else setTour(place)
  }
  const scene = useRef<ReturnType<typeof mountIsland> | null>(null)
  const [supported, setSupported] = useState(true)
  const [collapsed, setCollapsed] = useState(() => innerWidth <= 840)
  useEffect(() => {
    const compact = matchMedia('(max-width:840px)')
    const resize = () => setCollapsed(compact.matches)
    compact.addEventListener('change', resize)
    return () => compact.removeEventListener('change', resize)
  }, [])
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const sound = !muted
  const [reward, setReward] = useState(0)
  const audio = useRef<ReturnType<typeof islandSound> | null>(null)
  const previous = useRef(completed)
  const done = quests.filter((q) => q.status === 'completed').length

  useEffect(() => {
    audio.current = islandSound(sound)
    return () => audio.current?.dispose()
  }, [])
  useLayoutEffect(() => {
    if (!canvas.current!.getContext('webgl2', { alpha: true, antialias: true })) {
      setSupported(false)
      return
    }
    scene.current = mountIsland(
      canvas.current!,
      sky.current!,
      pins.current!,
      enter,
      (sound) => audio.current?.play(sound),
      character,
      () => setReflection((i) => (i + 1) % reflections.length),
    )
    return () => {
      scene.current?.dispose()
      scene.current = null
    }
  }, [])
  useLayoutEffect(() => {
    scene.current?.select(character)
  }, [character])
  useLayoutEffect(() => {
    scene.current?.setProgress(quests.length ? done / quests.length : 0, stages)
  }, [done, quests.length, stages])
  useLayoutEffect(() => {
    scene.current?.setTime(time)
  }, [time])
  useEffect(() => {
    audio.current?.visit(destination?.path === '/focus' && time.daylight ? 'meditate' : destination?.path)
  }, [time.daylight, destination])
  // Scene effects run before paint, so the page and the scene change together.
  useLayoutEffect(() => {
    scene.current?.setDestination(destination)
  }, [destination])
  useEffect(() => {
    scene.current?.pause(!!expanded)
    audio.current?.pause(!!expanded)
  }, [expanded])
  useEffect(() => {
    if (completed === previous.current + 1) {
      scene.current?.celebrate()
      audio.current?.play(taskProgress(completed).xp === 0 ? 'level' : 'reward')
    }
    previous.current = completed
  }, [completed])
  useEffect(() => {
    if (!reward) return
    const id = setTimeout(() => setReward(0), 1500)
    return () => clearTimeout(id)
  }, [reward])

  async function check(quest: Quest) {
    setError('')
    try {
      await toggle(quest)
      if (quest.status !== 'completed') {
        setReward(Date.now())
      } else setReward(0)
    } catch (e) {
      return setError(e instanceof Error ? e.message : 'Could not update quest')
    }
  }

  return (
    <main
      className="island"
      data-period={time.period}
      data-intro={!!intro && active}
      data-preview={!visit}
      data-visiting={!active}
      data-board={board}
      inert={expanded}
    >
      <canvas ref={sky} aria-hidden="true" />
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label={
          board
            ? 'Quest board'
            : destination
              ? destination.name + '. Press Enter to interact. Drag to rotate and scroll to zoom.'
              : 'Ember Isle. Move with WASD or the arrow keys. Press E near a landmark to visit. Press Enter to pet your character. Drag to rotate and scroll to zoom.'
        }
      />
      <div className="isle-markers" ref={pins} hidden={!supported} inert={!active}>
        {landmarks.map((place) => (
          <button key={place.path} aria-label={place.name + ' · ' + place.title} onClick={() => enter(place)}>
            <place.icon size={16} />
            <span>
              <kbd>E</kbd>
              {place.title}
            </span>
          </button>
        ))}
      </div>
      {destination && (
        <div className="visit-controls">
          <button onClick={returnHome ?? (() => setTour(undefined))} className="glass switch-view">
            <ArrowLeft size={17} />
            Ember Isle
          </button>
          {board ? (
            <section className="board-sheet" aria-label="Today’s quest board">
              <header>
                <span>{visit ? 'Today’s quests' : 'Sample quests'}</span>
                <span>
                  {done} / {quests.length}
                </span>
              </header>
              <div className="pinned-quests">
                {quests.map((q) => (
                  <div key={q._id} data-done={q.status === 'completed'}>
                    <button
                      role="checkbox"
                      aria-label={q.title}
                      aria-checked={q.status === 'completed'}
                      onClick={() => void check(q)}
                    >
                      <span>{q.status === 'completed' && <Check size={17} strokeWidth={3} />}</span>
                    </button>
                    <button title={q.title} onClick={() => (open ? open(q._id) : void check(q))}>
                      {q.title}
                    </button>
                  </div>
                ))}
                {!quests.length && <p>No quests for today yet.</p>}
                {error && <p role="alert">{error}</p>}
              </div>
            </section>
          ) : (
            <button className="visit-caption glass" onClick={() => scene.current?.interact()}>
              <destination.icon size={23} className="gold" />
              <span>
                <strong>
                  {destination.path === '/focus' && time.daylight
                    ? 'Meditation'
                    : destination.path === '/habits'
                      ? 'Water the garden'
                      : destination.path === '/dashboard'
                        ? 'Writing room'
                        : destination.name}
                </strong>
                <span aria-live="polite">
                  {destination.path === '/habits' ? gardenSummary(stages) : interactions[destination.path]}
                </span>
              </span>
            </button>
          )}
        </div>
      )}
      {active && intro}
      <div className="isle-title">
        <h1>Ember Isle</h1>
        <time dateTime={format(day, 'yyyy-MM-dd')}>{format(day, 'EEEE, MMMM d')}</time>
      </div>
      {active && <Progress completed={completed} />}
      <div className="isle-actions">
        <button
          className="glass round"
          aria-label={sound ? 'Mute island sounds' : 'Enable island sounds'}
          title={sound ? 'Mute island sounds' : 'Enable island sounds'}
          onClick={() => {
            update({ muted: sound })
            audio.current?.enable(!sound)
          }}
        >
          {sound ? <Volume2 /> : <VolumeX />}
        </button>
        {active && actions}
      </div>

      {active && (
        <section className="glass journal" aria-label="Daily quests">
          <button
            className="journal-title"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            <ScrollText className="gold" size={24} />
            <strong>{visit ? 'Daily quests' : 'Sample quests'}</strong>
            <span title="Complete quests to light the cabin">
              {done} / {quests.length}
            </span>
            {collapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </button>
          {!collapsed && (
            <>
              <div className="quest-list">
                {!quests.length && !creating && <p>Add your first quest for today.</p>}
                {quests.map((q) => {
                  const finished = q.status === 'completed'
                  const label = `Mark ${q.title} ${finished ? 'incomplete' : 'complete'}`
                  return (
                    <div className="quest" key={q._id} data-done={finished}>
                      <button
                        className="tick"
                        aria-label={label}
                        aria-pressed={finished}
                        onClick={() => check(q)}
                      >
                        {finished && <Check size={15} strokeWidth={3.5} />}
                      </button>
                      <button
                        className="quest-name"
                        onClick={() => (open ? open(q._id) : check(q))}
                        title={q.title}
                      >
                        {q.title}
                      </button>
                      {!finished &&
                        (q.status === 'overdue' ? (
                          <small>Late</small>
                        ) : (
                          q.priority &&
                          q.priority !== 'none' && (
                            <Flag
                              className={q.priority}
                              aria-label={q.priority + ' priority'}
                              size={15}
                              fill="currentColor"
                            />
                          )
                        ))}
                    </div>
                  )
                })}
              </div>
              {visit && (
                <button className="quest-board-link" onClick={() => visit('/today')}>
                  <ScrollText size={15} /> Open quest board
                </button>
              )}
              {error && <p role="alert">{error}</p>}
              {creating ? (
                <form
                  className="quick-add"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const title = String(new FormData(e.currentTarget).get('title')).trim()
                    if (!title) return
                    try {
                      await add(title)
                      setCreating(false)
                      setError('')
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Could not add quest')
                    }
                  }}
                >
                  <input
                    autoFocus
                    required
                    name="title"
                    aria-label="New quest"
                    placeholder="What’s the quest?"
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setCreating(false)
                    }}
                  />
                  <button type="submit" aria-label="Save quest">
                    <Check size={20} />
                  </button>
                  <button type="button" aria-label="Cancel" onClick={() => setCreating(false)}>
                    <X size={18} />
                  </button>
                </form>
              ) : (
                <button className="add-quest" onClick={() => setCreating(true)}>
                  <Plus size={18} /> Add quest
                </button>
              )}
            </>
          )}
        </section>
      )}
      {!supported && (
        <p className="graphics-error">The 3D island needs WebGL 2. Quests and focus are still available.</p>
      )}
      {active && reward > 0 && (
        <div key={reward} role="status" className="isle-reward">
          <Star fill="currentColor" size={22} />{' '}
          {taskProgress(completed).xp === 0 ? 'Level up!' : `+${taskXP} XP`}
        </div>
      )}
      {supported && (
        <>
          <div className="isle-hints">
            <span>
              {['W', 'A', 'S', 'D'].map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}{' '}
              Move
            </span>
            <span>
              <Mouse size={18} /> Drag to rotate
            </span>
          </div>
          <div className="camera-controls glass">
            <button aria-label="Zoom out" title="Zoom out" onClick={() => scene.current?.zoom(1 / 1.14)}>
              <Minus />
            </button>
            <button aria-label="Reset camera" title="Reset camera" onClick={() => scene.current?.reset()}>
              <LocateFixed />
            </button>
            <button aria-label="Zoom in" title="Zoom in" onClick={() => scene.current?.zoom(1.14)}>
              <Plus />
            </button>
          </div>
        </>
      )}
      {active && timer}
    </main>
  )
}
