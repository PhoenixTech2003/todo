import { IslandProvider, type Preferences } from './CharacterPicker'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Island } from './Island'
import type { Quest } from './Island'
import { PreviewTimer } from './Timer'

const sample: Quest[] = [
  { _id: '1', title: 'Sketch the new homepage', status: 'pending', priority: 'high' },
  { _id: '2', title: 'Review project notes', status: 'pending', priority: 'medium' },
  { _id: '3', title: 'Go for a sunset walk', status: 'pending', priority: 'low' },
  { _id: '4', title: 'Water the plants', status: 'completed' },
  { _id: '5', title: 'Read for 20 minutes', status: 'completed' },
]

export function Preview({
  actions,
  intro,
  preferences,
}: {
  actions?: ReactNode
  intro?: ReactNode
  preferences?: Preferences
}) {
  const [quests, setQuests] = useState(sample)
  return (
    <IslandProvider preferences={preferences}>
      <Island
        day={new Date()}
        intro={intro}
        quests={quests}
        completed={24 + quests.filter((q) => q.status === 'completed').length}
        add={async (title) =>
          setQuests((list) => [{ _id: crypto.randomUUID(), title, status: 'pending' }, ...list])
        }
        toggle={async (quest) =>
          setQuests((list) =>
            list.map((q) =>
              q._id === quest._id ? { ...q, status: q.status === 'completed' ? 'pending' : 'completed' } : q,
            ),
          )
        }
        actions={
          <>
            <span className="isle-demo" title="Sample tasks reset when you leave">
              Preview
            </span>
            {actions}
          </>
        }
        timer={<PreviewTimer />}
      />
    </IslandProvider>
  )
}
