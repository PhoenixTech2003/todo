import { CharacterPicker } from './CharacterPicker'
import { perLevel, taskProgress, taskXP } from './task-progress'

export function Progress({ completed, compact = false }: { completed: number; compact?: boolean }) {
  const { level, xp, total } = taskProgress(completed)
  return (
    <div
      className={compact ? 'task-level' : 'isle-profile'}
      title={`${completed} completed tasks · ${total} XP total. ${perLevel - xp} XP to level ${level + 1}. Each task earns ${taskXP} XP.`}
    >
      <CharacterPicker />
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
