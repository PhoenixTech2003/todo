import { perLevel, taskProgress, taskXP } from './task-progress'

export function Progress({ completed, compact = false }: { completed: number; compact?: boolean }) {
  const { level, xp, total } = taskProgress(completed)
  return (
    <div
      className={compact ? 'task-level' : 'isle-profile'}
      title={`${completed} completed tasks · ${total} XP total. ${perLevel - xp} XP to level ${level + 1}. Each task earns ${taskXP} XP.`}
    >
      <Portrait />
      <div>
        <div className="level" aria-live="polite" aria-atomic="true">
          <strong>Level {level}</strong>
          <span>
            {xp} / {perLevel} XP
          </span>
        </div>
        <div
          className="xp-track"
          role="progressbar"
          aria-label="XP toward next level"
          aria-valuenow={xp}
          aria-valuemax={perLevel}
        >
          <div style={{ width: (xp / perLevel) * 100 + '%' }} />
        </div>
      </div>
    </div>
  )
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
