import { useState } from 'react'
import { Search } from 'lucide-react'
import { CreateSubtaskDialog } from './add-subtask-dialog'
import { SubtaskItem } from './subtask-item'
import { SubtaskMeter } from './subtask-meter'
import type { Id } from '@todo/backend/convex/_generated/dataModel'
import type { SubTask } from '@/types/global'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

/**
 * The subtasks panel, maximised: every part on one large sheet with a search
 * line, the same controls as the panel, and an ⓘ for each part's particulars.
 */
export function SubtasksDialog({
  open,
  onOpenChange,
  todoId,
  todoTitle,
  subtasks,
  progress,
  onToggle,
  onDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  todoId: Id<'todos'>
  todoTitle: string
  subtasks: Array<SubTask>
  progress: { total: number; done: number }
  onToggle: (id: Id<'subTasks'>, checked: boolean) => void
  onDelete: (id: Id<'subTasks'>) => Promise<unknown>
}) {
  const [query, setQuery] = useState('')
  const term = query.trim().toLocaleLowerCase()
  const shown = term
    ? subtasks.filter((subtask) =>
        `${subtask.title} ${subtask.description ?? ''}`
          .toLocaleLowerCase()
          .includes(term),
      )
    : subtasks

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setQuery('')
        onOpenChange(next)
      }}
    >
      <DialogContent className="flex h-[min(85vh,52rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="flex-row items-center gap-3 border-b border-hairline bg-surface-sunken py-2.5 pr-12 pl-4 text-left">
          <DialogTitle className="label-meta shrink-0 text-muted-foreground">
            Subtasks
          </DialogTitle>
          <DialogDescription
            title={todoTitle}
            className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground/70"
          >
            {todoTitle}
          </DialogDescription>
          <CreateSubtaskDialog todoId={todoId} destination={todoTitle} />
        </DialogHeader>

        <div className="flex shrink-0 items-center gap-3 border-b border-hairline px-4 py-2.5">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search subtasks"
            aria-label="Search subtasks"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          {term && (
            <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
              {shown.length} of {subtasks.length}
            </span>
          )}
        </div>

        {progress.total > 0 && (
          <SubtaskMeter
            variant="bar"
            total={progress.total}
            done={progress.done}
            className="shrink-0 border-b border-hairline px-4 py-2.5"
          />
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {shown.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {term
                ? `No subtask matches “${query.trim()}”.`
                : 'No subtasks yet. Break this down if it helps.'}
            </p>
          ) : (
            <div className="divide-y divide-hairline px-4">
              {shown.map((subtask) => (
                <SubtaskItem
                  key={subtask._id}
                  st={subtask}
                  onToggle={() => onToggle(subtask._id, !subtask.completed)}
                  onDelete={() => onDelete(subtask._id)}
                  showInfo
                />
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
