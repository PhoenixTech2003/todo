import { useEffect, useRef } from 'react'
import { Search } from 'lucide-react'
import { useHotkey } from '@tanstack/react-hotkeys'
import { BackButton } from '../back-button'
import type { ReactNode } from 'react'

export function Collection({
  title,
  summary,
  kind,
  search,
  onSearch,
  action,
  children,
}: {
  title: string
  summary: string
  kind: 'inbox' | 'workspaces' | 'lists'
  search?: string
  onSearch: (term: string) => void
  action: ReactNode
  children: ReactNode
}) {
  const field = useRef<HTMLInputElement>(null)
  // Keep keystrokes synchronous while the router commits the previous query.
  useEffect(() => {
    const input = field.current
    if (input && document.activeElement !== input) input.value = search ?? ''
  }, [search])
  useHotkey('Mod+K', () => field.current?.focus())
  return (
    <div className="journal">
      <header className={'panorama ' + (kind === 'inbox' ? 'air' : 'village')}>
        {kind === 'lists' && <BackButton />}
        <h1>{title}</h1>
        <p>{summary}</p>
      </header>
      <div className="collection-tools">
        <label>
          <Search size={17} />
          <input
            ref={field}
            type="search"
            aria-label="Search"
            placeholder={'Search ' + kind}
            defaultValue={search ?? ''}
            onChange={(e) => onSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.currentTarget.value = ''
                onSearch('')
                field.current?.blur()
              }
            }}
          />
        </label>
        {action}
      </div>
      {children}
    </div>
  )
}
