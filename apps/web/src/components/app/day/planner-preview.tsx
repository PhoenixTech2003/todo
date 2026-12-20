import { useEffect, useState } from 'react'
import {
  Check,
  CircleCheck,
  Clock3,
  Leaf,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
} from 'lucide-react'
import { format } from 'date-fns'
import { clock } from '@todo/backend/convex/pomodoro/timer'

const tabs = [
  { name: 'Tasks', icon: CircleCheck },
  { name: 'Focus', icon: Timer },
  { name: 'Habits', icon: Leaf },
] as const

const examples = {
  Tasks: [
    {
      title: 'Review project brief',
      label: 'Work',
      time: '9:00 AM',
      done: true,
    },
    {
      title: 'Sketch homepage ideas',
      label: 'Design',
      time: '10:30 AM',
      done: false,
    },
    {
      title: 'Lunch with Mia',
      label: 'Personal',
      time: '12:30 PM',
      done: false,
    },
    { title: 'Send team update', label: 'Work', time: '3:00 PM', done: false },
  ],
  Habits: [
    { title: 'Morning walk', label: 'Health', time: '7:00 AM', done: true },
    {
      title: 'Read for 20 minutes',
      label: 'Learning',
      time: '1:00 PM',
      done: false,
    },
    {
      title: 'Write a journal entry',
      label: 'Personal',
      time: '8:00 PM',
      done: false,
    },
  ],
}

const duration = 25 * 60 * 1000

export function PlannerPreview() {
  const [tab, select] = useState<(typeof tabs)[number]['name']>('Tasks')
  const [lists, setLists] = useState(examples)
  const [endsAt, setEnd] = useState<number>()
  const [remaining, setRemaining] = useState(duration)
  const items = tab === 'Focus' ? [] : lists[tab]
  const done = items.filter((item) => item.done).length
  useEffect(() => {
    if (!endsAt) return
    const id = setInterval(() => {
      const left = Math.max(0, endsAt - Date.now())
      setRemaining(left)
      if (!left) setEnd(undefined)
    }, 250)
    return () => clearInterval(id)
  }, [endsAt])
  return (
    <section className="sample" aria-label="Interactive sample planner">
      <header>
        <div>
          <h2>Today</h2>
          <time suppressHydrationWarning>
            {format(new Date(), 'EEEE, MMMM d')}
          </time>
        </div>
        <div className="sample-tabs" role="group" aria-label="Preview tools">
          {tabs.map(({ name, icon: Icon }) => (
            <button
              key={name}
              aria-pressed={tab === name}
              onClick={() => select(name)}
            >
              <Icon size={16} />
              {name}
            </button>
          ))}
        </div>
      </header>
      {tab === 'Focus' ? (
        <div className="trial-focus">
          <span>{remaining ? 'Focus session' : 'Session complete'}</span>
          <strong>{clock(remaining)}</strong>
          <div>
            <button
              onClick={() =>
                setEnd(
                  endsAt ? undefined : Date.now() + (remaining || duration),
                )
              }
            >
              {endsAt ? <Pause size={16} /> : <Play size={16} />}
              {endsAt
                ? 'Pause'
                : remaining && remaining !== duration
                  ? 'Resume'
                  : 'Start focus'}
            </button>
            <button
              aria-label="Reset timer"
              onClick={() => {
                setEnd(undefined)
                setRemaining(duration)
              }}
            >
              <RotateCcw size={18} />
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="sample-total">
            <progress
              className="day-progress"
              value={done}
              max={items.length}
            />
            <span aria-live="polite">
              {done} of {items.length} done
            </span>
          </div>
          {items.map((item, index) => (
            <button
              key={index}
              role="checkbox"
              aria-checked={item.done}
              className="sample-row"
              onClick={() =>
                setLists({
                  ...lists,
                  [tab]: items.map((row, i) =>
                    i === index ? { ...row, done: !row.done } : row,
                  ),
                })
              }
            >
              <span className="task-dot">
                {item.done && <Check size={14} strokeWidth={3} />}
              </span>
              <span>{item.title}</span>
              {item.label && <small data-tag={item.label}>{item.label}</small>}
              {item.time && (
                <time>
                  <Clock3 size={14} />
                  {item.time}
                </time>
              )}
            </button>
          ))}
          <form
            key={tab}
            onSubmit={(event) => {
              event.preventDefault()
              const field = event.currentTarget.elements.namedItem(
                'item',
              ) as HTMLInputElement
              const title = field.value.trim()
              if (!title) {
                field.focus()
                return
              }
              setLists({
                ...lists,
                [tab]: [...items, { title, label: '', time: '', done: false }],
              })
              field.value = ''
            }}
          >
            <button aria-label="Add to preview">
              <Plus size={19} />
            </button>
            <input
              name="item"
              aria-label={
                tab === 'Tasks' ? 'New sample task' : 'New sample habit'
              }
              placeholder={tab === 'Tasks' ? 'Add a task' : 'Add a habit'}
              maxLength={120}
            />
            <span>Preview</span>
          </form>
        </>
      )}
    </section>
  )
}
