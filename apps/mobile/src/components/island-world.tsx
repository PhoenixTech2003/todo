'use dom'

import { useRef } from 'react'
import { Island, IslandProvider, Preview, landmarks } from '@todo/island'
import type { IslandSettings, Place, Quest } from '@todo/island'
import type { Stage } from '@todo/island/progress'
import type { DOMProps } from 'expo/dom'
import './island-world.css'

type Path = Place['path'] | '/island' | '/wrapped' | '/plan' | '/account'
type World = {
  page: string
  expanded: boolean
  date: string
  completed: number
  quests: Array<Quest>
  stages: Array<Stage>
  visit: (path: Path) => Promise<void>
  open: (id: string) => Promise<void>
  add: (title: string) => Promise<void>
  toggle: (id: string, completed: boolean) => Promise<void>
}
type Props = {
  settings: IslandSettings
  save: (value: IslandSettings) => Promise<void>
  dom?: DOMProps
} & (World | { signIn: () => Promise<void> })

const sections: Record<string, Place['path']> = {
  workspaces: '/dashboard',
  plan: '/calendar',
  wrapped: '/today',
}

export default function IslandWorld(props: Props) {
  const preferences = { initial: props.settings, save: props.save }
  if ('signIn' in props)
    return (
      <Preview
        preferences={preferences}
        actions={
          <button
            className="glass switch-view"
            onClick={() => void props.signIn()}
          >
            Sign in
          </button>
        }
      />
    )
  const { page, visit } = props
  const path = sections[page] ?? '/' + page
  return (
    <IslandProvider preferences={preferences}>
      <Island
        day={new Date(props.date + 'T12:00:00')}
        quests={props.quests}
        completed={props.completed}
        stages={props.stages}
        destination={landmarks.find((place) => place.path === path)}
        expanded={props.expanded}
        visit={visit}
        returnHome={() => void visit('/island')}
        open={props.open}
        toggle={(quest) =>
          props.toggle(quest._id, quest.status !== 'completed')
        }
        add={props.add}
        actions={<Places visit={visit} />}
        timer={
          <div className="isle-timer glass">
            <button
              className="timer-toggle"
              onClick={() => void visit('/focus')}
            >
              Focus timer
            </button>
          </div>
        }
      />
    </IslandProvider>
  )
}

function Places({ visit }: Pick<World, 'visit'>) {
  const dialog = useRef<HTMLDialogElement>(null)
  function go(path: Path) {
    dialog.current?.close()
    void visit(path)
  }
  return (
    <>
      <button
        className="glass switch-view"
        onClick={() => dialog.current?.showModal()}
      >
        Places
      </button>
      <dialog ref={dialog} className="mobile-places" aria-label="Places">
        <header>
          Places
          <button aria-label="Close" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </header>
        {landmarks.map((place) => (
          <button key={place.path} onClick={() => go(place.path)}>
            <place.icon size={19} />
            {place.title}
            <span>{place.name}</span>
          </button>
        ))}
        <footer>
          <button onClick={() => go('/plan')}>Plan</button>
          <button onClick={() => go('/wrapped')}>Wrapped</button>
          <button onClick={() => go('/account')}>Account</button>
        </footer>
      </dialog>
    </>
  )
}
