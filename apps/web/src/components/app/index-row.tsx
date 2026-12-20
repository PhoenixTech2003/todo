import { FolderOpen, ListChecks, Pencil, Trash2 } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import type { LinkProps } from '@tanstack/react-router'
import { openedAgo } from '@/lib/todo-time'
import { Button } from '@/components/ui/button'

export function IndexRow({
  title,
  kind,
  detail,
  createdAt,
  linkProps,
  onEdit,
  onDelete,
  editLabel,
  deleteLabel,
  children,
}: {
  title: string
  /** What this row is, set in the structural voice. */
  kind: string
  detail: string
  createdAt: number
  linkProps: LinkProps
  onEdit: () => void
  onDelete: () => void
  editLabel: string
  deleteLabel: string
  /** Dialogs the row owns, rendered outside the link's stretched hit area. */
  children?: ReactNode
}) {
  const opened = openedAgo(createdAt)
  const Icon = kind === 'List' ? ListChecks : FolderOpen
  return (
    <article className="folder">
      {children}
      <div className="flex items-center gap-1">
        <span className="folder-mark">
          <Icon size={24} />
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={editLabel}
          onClick={onEdit}
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={deleteLabel}
          onClick={onDelete}
          className="hover:text-destructive"
        >
          <Trash2 />
        </Button>
      </div>
      <h2>
        <Link {...linkProps}>{title}</Link>
      </h2>
      <span title={opened.long}>{detail}</span>
    </article>
  )
}
