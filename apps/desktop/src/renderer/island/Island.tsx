import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { format } from 'date-fns'
import {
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
import { mountIsland } from './scene'
import './island.css'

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
  actions: ReactNode
  timer: ReactNode
}

function Portrait() {
  return (
    <svg className="fox-portrait" viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="38" fill="#7253a2" stroke="#ffda8b" strokeWidth="3" />
      <path
        fill="#432954"
        d="M11 48 10 12Q11 9 15 11L33 22Q40 20 47 22L65 11Q69 9 70 13L69 48 75 54 54 64 40 71 25 64 5 54Z"
      />
      <path fill="#ff9432" d="M14 46 13 14 34 26Q40 24 46 26L67 14 66 46 71 53 40 68 9 53Z" />
      <path fill="#ffbd52" d="m14 15 19 11-10 5-8 10ZM66 15 47 26 57 31 65 41Z" />
      <path fill="#873b45" d="m17 22 10 7-9 9Zm46 0-10 7 9 9Z" />
      <path fill="#f66728" d="M10 52 24 34 40 53 55 33 70 52 40 66Z" />
      <path fill="#ffefc9" d="M10 53Q22 39 40 54 58 39 70 53L40 68Z" />
      <g fill="#321f39">
        <ellipse cx="28" cy="44" rx="3" ry="4.5" />
        <ellipse cx="52" cy="44" rx="3" ry="4.5" />
        <path d="M35 54Q40 51 45 54Q46 56 40 60Q34 56 35 54Z" />
      </g>
      <path d="M23 65 40 71 57 65 54 74Q40 80 26 74Z" fill="#4dd5b4" />
    </svg>
  )
}

export function Island({ day, quests, completed, add, toggle, open, actions, timer }: IslandProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const sky = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof mountIsland> | null>(null)
  const [supported, setSupported] = useState(true)
  const [collapsed, setCollapsed] = useState(() => innerWidth <= 840)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const [sound, setSound] = useState(() => localStorage.getItem('island-muted') !== 'true')
  const [reward, setReward] = useState(0)
  const audio = useRef<AudioContext | null>(null)
  const level = 1 + Math.floor(completed / 10)
  const xp = (completed % 10) * 10
  const done = quests.filter((q) => q.status === 'completed').length

  useEffect(() => {
    if (!canvas.current!.getContext('webgl2', { alpha: true, antialias: true })) {
      setSupported(false)
      return
    }
    scene.current = mountIsland(canvas.current!, sky.current!)
    return () => {
      scene.current?.dispose()
      scene.current = null
      void audio.current?.close()
      audio.current = null
    }
  }, [])
  useEffect(() => {
    scene.current?.setProgress(quests.length ? done / quests.length : 0)
  }, [done, quests.length])
  useEffect(() => {
    if (!reward) return
    const id = setTimeout(() => setReward(0), 1500)
    return () => clearTimeout(id)
  }, [reward])

  function chime() {
    const ctx = (audio.current ??= new AudioContext())
    for (const [i, frequency] of [659, 988, 1319].entries()) {
      const start = ctx.currentTime + i * 0.074
      const tone = ctx.createOscillator(),
        gain = ctx.createGain()
      tone.frequency.value = frequency
      gain.gain.setValueAtTime(0.065, start)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55)
      tone.connect(gain).connect(ctx.destination)
      tone.start(start)
      tone.stop(start + 0.6)
    }
  }
  async function check(quest: Quest) {
    setError('')
    try {
      await toggle(quest)
      if (quest.status !== 'completed') {
        setReward(Date.now())
        scene.current?.celebrate()
      } else setReward(0)
    } catch (e) {
      return setError(e instanceof Error ? e.message : 'Could not update quest')
    }
    if (quest.status !== 'completed' && sound) chime()
  }

  return (
    <main className="island">
      <canvas ref={sky} aria-hidden="true" />
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Ember Isle. Move with WASD or the arrow keys. Drag to rotate and scroll to zoom."
      />
      <div className="isle-title">
        <h1>Ember Isle</h1>
        <time dateTime={format(day, 'yyyy-MM-dd')}>{format(day, 'EEEE, MMMM d')}</time>
      </div>
      <div className="isle-profile" title="Each completed task earns 10 XP. Gain a level every 100 XP.">
        <Portrait />
        <div>
          <div className="level">
            <strong>Level {level}</strong>
            <span>{xp} / 100 XP</span>
          </div>
          <div className="xp-track">
            <div style={{ width: xp + '%' }} />
          </div>
        </div>
      </div>
      <div className="isle-actions">
        <button
          className="glass round"
          aria-label={sound ? 'Mute quest sounds' : 'Enable quest sounds'}
          title={sound ? 'Mute quest sounds' : 'Enable quest sounds'}
          onClick={() => {
            localStorage.setItem('island-muted', String(sound))
            setSound(!sound)
            if (!sound) chime()
          }}
        >
          {sound ? <Volume2 /> : <VolumeX />}
        </button>
        {actions}
      </div>

      <section className="glass journal" aria-label="Daily quests">
        <button className="journal-title" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
          <ScrollText className="gold" size={24} />
          <strong>Daily quests</strong>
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
                    <button className="tick" aria-label={label} aria-pressed={finished} onClick={() => check(q)}>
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
      {!supported && (
        <p className="graphics-error">The 3D island needs WebGL 2. Quests and focus are still available.</p>
      )}
      {reward > 0 && (
        <div key={reward} role="status" className="isle-reward">
          <Star fill="currentColor" size={22} /> +10 XP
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
      {timer}
    </main>
  )
}
