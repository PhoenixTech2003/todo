import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { CheckIcon, Inbox, NotebookPen, Repeat, SendHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { describeRecurrence } from '@todo/backend/convex/todos/recurrence'
import { describeReminders } from '@todo/backend/convex/notifications/reminderTimes'
import { bySubtaskOrder } from '@todo/backend/convex/todos/order'
import { BackButton } from '../back-button'
import { PRIORITY_SPINE } from './entry-fields'
import type { ReactNode } from 'react'
import type { NoteTaskDetails } from '@/hooks/use-note-task'
import { useNoteTask } from '@/hooks/use-note-task'
import { Docket, DocketHeader } from '@/components/app/docket'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { gutterInk, gutterTime } from '@/lib/todo-time'
import { cn } from '@/lib/utils'

function Particular({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex items-baseline gap-3 px-4 py-2.5">
      <dt className="label-meta w-20 shrink-0 text-muted-foreground/70">
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-sm">{children}</dd>
    </div>
  )
}

/**
 * A brainstorming task still in Notes, laid out like a todo's own page. It
 * can't be changed here; transferring it makes it a todo.
 */
export function NoteTaskPage({
  noteId,
  entryId,
}: {
  noteId: string
  entryId: string
}) {
  const { loaded, transfer } = useNoteTask(noteId, entryId)

  if (loaded.status === 'loading')
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 journal-panel">
        <BackButton />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    )
  if (loaded.status === 'error' || !loaded.details)
    return (
      <div className="flex flex-col gap-4 journal-panel">
        <BackButton />
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            {loaded.status === 'error'
              ? 'Notes could not be reached'
              : 'This task is no longer in Notes'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {loaded.status === 'error'
              ? loaded.message
              : 'It may have been transferred, ticked off or deleted.'}
          </p>
        </div>
      </div>
    )
  return <LoadedNoteTask details={loaded.details} transfer={transfer} />
}

function LoadedNoteTask({
  details: { noteTitle, link, task },
  transfer,
}: {
  details: NoteTaskDetails
  transfer: () => Promise<null>
}) {
  const router = useRouter()
  const [sending, setSending] = useState(false)
  const due = gutterTime(task.dueDate || undefined, task.dueTime || undefined)
  const place = link ? link.listTitle : 'the inbox'
  const subtasks = task.subtasks
    .filter((subtask) => subtask.title.trim())
    .sort(bySubtaskOrder)
  const done = subtasks.filter((subtask) => subtask.completed).length

  const handleTransfer = () => {
    setSending(true)
    toast.promise(transfer(), {
      loading: 'Transferring from Notes…',
      success: () => {
        router.history.back()
        return `"${task.title}" transferred to ${place}`
      },
      error: (error: unknown) => {
        setSending(false)
        return error instanceof Error &&
          'data' in error &&
          typeof error.data === 'string'
          ? error.data
          : 'This task could not be transferred.'
      },
    })
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 journal-panel">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-4">
          <BackButton />
          <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
            <NotebookPen className="size-3.5 shrink-0" />
            <span>Notes</span>
            <span className="text-muted-foreground/40">/</span>
            <span className="truncate text-foreground/70">
              {noteTitle || 'Untitled'}
            </span>
          </span>
        </div>
        <Button
          size="sm"
          className="h-8 gap-1.5 text-xs"
          disabled={sending}
          onClick={handleTransfer}
        >
          <SendHorizontal className="size-3.5" />
          Transfer to {place}
        </Button>
      </header>

      <div
        style={
          { '--spine': PRIORITY_SPINE[task.priority] } as React.CSSProperties
        }
        className="spine flex items-start gap-3 py-1 pr-1 pl-5"
      >
        <NotebookPen
          className="mt-2 size-5 shrink-0 text-muted-foreground"
          aria-hidden
        />
        <h1 className="min-w-0 flex-1 text-2xl leading-tight font-bold tracking-tight sm:text-3xl">
          {task.title}
          {task.recurrence && (
            <Repeat
              aria-hidden
              className="ml-2 inline size-4 align-[0px] text-muted-foreground/60"
            />
          )}
        </h1>
        <span
          data-numeric
          className={cn(
            'mt-2 shrink-0 font-mono text-sm font-semibold',
            gutterInk[due.tone],
          )}
        >
          {due.short}
        </span>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section
          aria-label="Description"
          className="edge-lit rounded-lg border border-hairline bg-card px-4 py-4 shadow-elev-2 sm:px-6"
        >
          {task.description.trim() ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap">
              {task.description}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">No description.</p>
          )}
        </section>

        <div className="flex flex-col gap-6">
          <Docket>
            <DocketHeader label="Particulars" />
            <dl className="divide-y divide-hairline">
              <Particular label="Goes to">
                {link ? (
                  <span className="truncate">
                    {link.workspaceTitle} / {link.listTitle}
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <Inbox className="size-3.5" /> Inbox
                  </span>
                )}
              </Particular>
              <Particular label="Due">
                {task.dueDate ? (
                  <time dateTime={task.dueDate}>{due.long}</time>
                ) : (
                  <span className="text-muted-foreground">No due date</span>
                )}
              </Particular>
              <Particular label="Reminder">
                {task.reminders.length ? (
                  describeReminders(task.reminders)
                ) : (
                  <span className="text-muted-foreground">None</span>
                )}
              </Particular>
              <Particular label="Repeats">
                {task.recurrence ? (
                  describeRecurrence(task.recurrence)
                ) : (
                  <span className="text-muted-foreground">Never</span>
                )}
              </Particular>
              <Particular label="Priority">
                {task.priority === 'none' ? (
                  <span className="text-muted-foreground">Unset</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="h-3 w-[3px] rounded-full"
                      style={{ background: PRIORITY_SPINE[task.priority] }}
                    />
                    <span className="capitalize">{task.priority}</span>
                  </span>
                )}
              </Particular>
              <Particular label="Status">
                <span className="text-muted-foreground">
                  In Notes, not transferred
                </span>
              </Particular>
            </dl>
          </Docket>

          <Docket>
            <DocketHeader
              label="Subtasks"
              count={subtasks.length > 0 ? subtasks.length : undefined}
            />
            {subtasks.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                No subtasks.
              </p>
            ) : (
              <ul className="divide-y divide-hairline px-4">
                {subtasks.map((subtask) => (
                  <li
                    key={subtask.entryId}
                    className="flex items-start gap-3 py-2.5 text-sm"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'mt-0.5 h-4 w-[3px] shrink-0 rounded-full',
                        subtask.completed && 'opacity-30',
                      )}
                      style={{
                        background:
                          subtask.priority && subtask.priority !== 'none'
                            ? PRIORITY_SPINE[subtask.priority]
                            : 'transparent',
                      }}
                    />
                    <span
                      className={cn(
                        'mt-px flex size-4 shrink-0 items-center justify-center rounded-[5px] border',
                        subtask.completed
                          ? 'border-primary bg-primary'
                          : 'border-hairline-strong bg-surface-sunken',
                      )}
                    >
                      {subtask.completed && (
                        <CheckIcon className="size-3 stroke-[3.5px] text-primary-foreground" />
                      )}
                    </span>
                    <span
                      className={cn(
                        subtask.completed &&
                          'text-muted-foreground line-through decoration-muted-foreground/50',
                      )}
                    >
                      {subtask.title}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {subtasks.length > 0 && (
              <p className="border-t border-hairline px-4 py-2 font-mono text-[10px] text-muted-foreground">
                {done} of {subtasks.length} done
              </p>
            )}
          </Docket>
        </div>
      </div>
    </div>
  )
}
