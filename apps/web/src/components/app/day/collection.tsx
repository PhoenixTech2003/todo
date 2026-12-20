import { BackButton } from '../back-button'
import type { ReactNode } from 'react'

export function Collection({
  title,
  summary,
  kind,
  action,
  children,
}: {
  title: string
  summary: string
  kind: 'inbox' | 'workspaces' | 'lists'
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="journal">
      <header className={'panorama ' + (kind === 'inbox' ? 'air' : 'village')}>
        {kind === 'lists' && <BackButton />}
        <h1>{title}</h1>
        <p>{summary}</p>
      </header>
      {action && <div className="collection-tools">{action}</div>}
      {children}
    </div>
  )
}
