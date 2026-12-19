import { createContext, useContext, useState, type ReactNode } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { Root as Popover, Portal, Content, Trigger as PopoverTrigger } from '@radix-ui/react-popover'
import { characters, type Character } from './characters'
import './characters.css'

export type IslandSettings = { character: Character; muted: boolean }
export type Preferences = { initial: IslandSettings; save: (settings: IslandSettings) => void }

const Choice = createContext<(IslandSettings & { update: (change: Partial<IslandSettings>) => void }) | null>(
  null,
)

export function IslandProvider({
  children,
  preferences,
}: {
  children: ReactNode
  preferences?: Preferences
}) {
  const [settings, setSettings] = useState<IslandSettings>(() => {
    if (preferences) return preferences.initial
    const saved = localStorage.getItem('island-character')
    return {
      character: characters.find((kind) => kind === saved) ?? 'Fox',
      muted: localStorage.getItem('island-muted') === 'true',
    }
  })
  function update(change: Partial<IslandSettings>) {
    const next = { ...settings, ...change }
    setSettings(next)
    if (preferences) preferences.save(next)
    else {
      localStorage.setItem('island-character', next.character)
      localStorage.setItem('island-muted', String(next.muted))
    }
  }
  return <Choice.Provider value={{ ...settings, update }}>{children}</Choice.Provider>
}

export function useIslandSettings() {
  const choice = useContext(Choice)
  if (!choice) throw new Error('IslandProvider is required')
  return choice
}

export function CharacterPicker() {
  const { character: current, update } = useIslandSettings()
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className="character-trigger"
          aria-label={'Change character, current character ' + current}
          title="Change character"
        >
          <Portrait kind={current} />
          <ChevronDown aria-hidden size={14} strokeWidth={3} />
        </button>
      </PopoverTrigger>
      <Portal>
        <Content
          className="character-menu"
          aria-label="Choose your character"
          align="start"
          sideOffset={10}
          collisionPadding={10}
        >
          <h2>Choose your character</h2>
          <div>
            {characters.map((kind) => (
              <button
                key={kind}
                aria-pressed={current === kind}
                onClick={() => {
                  update({ character: kind })
                  setOpen(false)
                }}
              >
                <Portrait kind={kind} />
                {kind}
                {current === kind && <Check size={16} strokeWidth={3} aria-hidden />}
              </button>
            ))}
          </div>
        </Content>
      </Portal>
    </Popover>
  )
}

function Portrait({ kind }: { kind: Character }) {
  const cat = kind === 'Black cat'
  const rabbit = kind === 'Rabbit'
  return (
    <svg className="character-portrait" viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="38" fill={cat ? '#978cdb' : '#7253a2'} stroke="#ffda8b" strokeWidth="3" />
      {kind === 'Fox' ? (
        <FoxFace />
      ) : (
        <>
          <path fill={cat ? '#ffb72f' : rabbit ? '#ea5b98' : '#88cd55'} d="M18 66Q40 87 62 66L51 59H29Z" />
          {[-1, 1].map((s) => (
            <g key={s} transform={s < 0 ? 'translate(80 0) scale(-1 1)' : undefined}>
              {cat ? (
                <>
                  <path d="M11 41 10 10Q11 7 15 10L36 26" fill="#2a233d" />
                  <path d="M16 33 15 17 27 26" fill="#ef8aa5" />
                </>
              ) : rabbit ? (
                <g transform="rotate(-14 28 29)">
                  <ellipse cx="28" cy="23" rx="9" ry="21" fill="#fff7e8" stroke="#432954" strokeWidth="2" />
                  <ellipse cx="28" cy="22" rx="4.5" ry="14" fill="#ff91ad" />
                </g>
              ) : (
                <circle cx="18" cy="25" r="13" fill="#2e2342" />
              )}
            </g>
          ))}
          <ellipse
            cx="40"
            cy={rabbit ? 49 : 44}
            rx={rabbit ? 27 : 31}
            ry={rabbit ? 21 : 26}
            fill={cat ? '#352e53' : '#fff6e7'}
            stroke="#342445"
            strokeWidth="2.5"
          />
          {[-1, 1].map((s) => (
            <g key={s} transform={s < 0 ? 'translate(80 0) scale(-1 1)' : undefined}>
              {kind === 'Panda' && (
                <ellipse cx="26" cy="44" rx="9" ry="12" fill="#322448" transform="rotate(36 26 44)" />
              )}
              {cat && (
                <>
                  <ellipse cx="26" cy="43" rx="7" ry="8" fill="#9ef6da" />
                  <path d="M22 53 5 50M22 57 6 59" stroke="#ede4f9" strokeWidth="1.5" strokeLinecap="round" />
                </>
              )}
              {rabbit && <ellipse cx="22" cy="55" rx="6" ry="3.5" fill="#ffb2bd" />}
              <ellipse cx="27" cy={rabbit ? 48 : 43} rx={cat ? 2.5 : 3.8} ry="5" fill="#21152b" />
              <circle cx="26" cy={rabbit ? 46 : 41} r="1.7" fill="#fff" />
            </g>
          ))}
          <path
            d="M35 53 Q40 51 45 53 Q45 55 40 58 Q35 55 35 53"
            fill={kind === 'Panda' ? '#281c3c' : '#ff859f'}
          />
          <path
            d="M34 59Q37 63 40 58Q43 63 46 59"
            stroke={cat ? '#fff2d6' : '#57334c'}
            fill="none"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  )
}

function FoxFace() {
  return (
    <>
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
    </>
  )
}
