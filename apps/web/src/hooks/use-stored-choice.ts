import { useState } from 'react'

/**
 * One of a few choices, remembered in this browser so the next visit opens on
 * it. Anything stored that is no longer a choice falls back to the first.
 */
export function useStoredChoice<T extends string>(
  key: string,
  choices: ReadonlyArray<T>,
) {
  const [choice, setChoice] = useState<T>(() => {
    try {
      const stored = localStorage.getItem(key)
      return choices.find((c) => c === stored) ?? choices[0]
    } catch {
      return choices[0]
    }
  })
  const choose = (next: T) => {
    setChoice(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      // Private windows may refuse storage; the choice still holds for now.
    }
  }
  return [choice, choose] as const
}
