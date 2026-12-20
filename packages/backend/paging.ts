import { useState } from 'react'

export type PageControls = {
  current: number
  pages: number
  total: number
  start: number
  end: number
  go: (page: number) => void
}

export function pageRange(total: number, size: number, requested: number) {
  const pages = Math.max(1, Math.ceil(total / size))
  const current = Math.min(pages, Math.max(1, requested))
  const start = (current - 1) * size
  return { current, pages, total, start, end: Math.min(start + size, total) }
}

/** Each list owns its cursor. A changed query resets it, a shrinking list clamps it. */
export function usePages<T>(
  items: ReadonlyArray<T>,
  filters?: unknown,
  size = 6,
) {
  const key = JSON.stringify([filters, size])
  const [cursor, set] = useState({ key, page: 1 })
  const range = pageRange(
    items.length,
    size,
    cursor.key === key ? cursor.page : 1,
  )
  const go = (page: number) => set({ key, page })
  if (cursor.key !== key || cursor.page !== range.current) go(range.current)
  return {
    visible: items.slice(range.start, range.end),
    controls: { ...range, go },
  }
}
