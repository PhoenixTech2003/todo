import { useState } from 'react'
import { format } from 'date-fns'
import { CheckIcon, Info, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  describeReminders,
  remindersOf,
} from '@todo/backend/convex/notifications/reminderTimes'
import { DeleteDialog } from '../delete-dialog'
import { EntrySlip } from './entry-slip'
import { UpdateSubtaskForm } from './subtask-form'
import { PRIORITY_SPINE } from './entry-fields'
import type { SubTask } from '@/types/global'
import { cn } from '@/lib/utils'
import { GUTTER } from '@/components/app/docket'
import { gutterInk, gutterTime } from '@/lib/todo-time'
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card'

/**
 * A part, printed as the entry it is: the same checkbox, the same title, the
 * same gutter of time on the right. The only thing that marks
 * it as subordinate is the sheet it sits on.
 */
export function SubtaskItem({
  st,
  onToggle,
  onDelete,
  showInfo = false,
}: {
  st: SubTask
  onToggle: (id: string, checked: boolean) => void
  onDelete: (id: string) => Promise<unknown>
  /** An ⓘ that shows everything about the part on hover. */
  showInfo?: boolean
}) {
  const [isOpenUpdate, setIsOpenUpdate] = useState(false)
  const [isOpenDelete, setIsOpenDelete] = useState(false)

  const due = gutterTime(st.dueDate, st.dueTime)

  return (
    <div className="group flex items-start gap-3 py-2.5 transition-colors duration-[var(--dur-2)] ease-[var(--ease-standard)] hover:bg-accent/45">
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
        {/* Its priority, as the stroke a todo carries in its margin. */}
        <span
          aria-hidden
          className={cn(
            'mt-0.5 h-4 w-[3px] shrink-0 rounded-full',
            st.completed && 'opacity-30',
          )}
          style={{
            background:
              st.priority && st.priority !== 'none'
                ? PRIORITY_SPINE[st.priority]
                : 'transparent',
          }}
        />
        {/* The same two states as a todo: a shallow well, or ink laid down. */}
        <span className="relative mt-0.5 flex size-4 shrink-0">
          <input
            type="checkbox"
            checked={!!st.completed}
            onChange={(e) => onToggle(st._id, e.target.checked)}
            className={cn(
              'peer size-4 cursor-pointer appearance-none rounded-[5px] border',
              'transition-[background-color,border-color,box-shadow] duration-[var(--dur-2)] ease-[var(--ease-out)]',
              'border-hairline-strong bg-surface-sunken shadow-inset-well',
              'checked:border-primary checked:bg-primary',
            )}
          />
          <CheckIcon className="pointer-events-none absolute inset-0 m-auto size-3 stroke-[3.5px] text-primary-foreground opacity-0 peer-checked:opacity-100" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span
            className={cn(
              'min-w-0 truncate text-sm leading-snug',
              st.completed &&
                'text-muted-foreground line-through decoration-muted-foreground/50',
            )}
          >
            {st.title}
            {st.priority && st.priority !== 'none' && (
              <span className="sr-only">, {st.priority} priority</span>
            )}
          </span>
        </span>
      </label>

      {showInfo && <SubtaskInfo st={st} />}

      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-[var(--dur-2)] group-hover:opacity-100 focus-within:opacity-100">
        <button
          type="button"
          onClick={() => setIsOpenUpdate(true)}
          aria-label={`Edit ${st.title}`}
          className="rounded-sm p-1 text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
        >
          <Pencil className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setIsOpenDelete(true)}
          aria-label={`Delete ${st.title}`}
          className="rounded-sm p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>

      {/* The gutter, in the same column the parent entry keeps it. */}
      <span
        data-numeric
        title={due.long}
        className={cn(
          'mt-0.5 font-mono text-[11px] leading-5 font-semibold',
          GUTTER,
          'w-12',
          st.completed ? 'text-muted-foreground/40' : gutterInk[due.tone],
        )}
      >
        {due.short}
      </span>

      <EntrySlip
        open={isOpenUpdate}
        onOpenChange={setIsOpenUpdate}
        label="Edit part"
        description="Change this subtask's title, note, due date or priority."
      >
        <UpdateSubtaskForm
          subtask={st}
          setUpdateDialogIsOpen={setIsOpenUpdate}
        />
      </EntrySlip>

      <DeleteDialog
        showTrigger={false}
        isOpen={isOpenDelete}
        setIsOpen={setIsOpenDelete}
        dialogTitle={`This action will permanently delete the ${st.title} subtask`}
        handleDelete={() => {
          const deletePromise = onDelete(st._id)
          toast.promise(deletePromise, {
            loading: 'deleting subtask',
            success: () => {
              setIsOpenDelete(false)
              return 'Subtask deleted successfully'
            },
            error: 'Failed to delete subtask',
          })
        }}
      />
    </div>
  )
}

/** One line of the info card: label in the structural voice, value in ink. */
function InfoLine({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-baseline gap-3 py-1.5">
      <dt className="label-meta w-[4.5rem] shrink-0 text-muted-foreground/70">
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-[13px] break-words">{children}</dd>
    </div>
  )
}

/** Everything about a part, on hover or focus of its ⓘ. */
function SubtaskInfo({ st }: { st: SubTask }) {
  const due = gutterTime(st.dueDate, st.dueTime)
  const reminders = remindersOf(st)
  const priority = st.priority ?? 'none'
  return (
    <HoverCard openDelay={150} closeDelay={80}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          aria-label={`About ${st.title}`}
          className="mt-0.5 shrink-0 rounded-sm p-0.5 text-muted-foreground/70 transition-colors hover:text-foreground focus-visible:text-foreground"
        >
          <Info className="size-3.5" />
        </button>
      </HoverCardTrigger>
      <HoverCardContent
        align="end"
        collisionPadding={12}
        className="edge-lit w-80 rounded-lg border-hairline bg-card p-0 shadow-elev-3"
      >
        <div
          className="spine border-b border-hairline py-3 pr-4 pl-5"
          style={
            {
              '--spine': PRIORITY_SPINE[priority],
            } as React.CSSProperties
          }
        >
          <p
            className={cn(
              'text-sm leading-snug font-semibold break-words',
              st.completed &&
                'text-muted-foreground line-through decoration-muted-foreground/50',
            )}
          >
            {st.title}
          </p>
        </div>
        <dl className="divide-y divide-hairline px-4 py-1">
          <InfoLine label="Priority">
            {priority === 'none' ? (
              <span className="text-muted-foreground">Unset</span>
            ) : (
              <span className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="h-3 w-[3px] rounded-full"
                  style={{ background: PRIORITY_SPINE[priority] }}
                />
                <span className="capitalize">{priority}</span>
              </span>
            )}
          </InfoLine>
          <InfoLine label="Status">
            {st.completed
              ? st.completedAt
                ? `Done ${format(st.completedAt, 'd MMM yyyy, HH:mm')}`
                : 'Done'
              : 'Open'}
          </InfoLine>
          <InfoLine label="Due">
            {st.dueDate ? (
              <span className={cn(!st.completed && gutterInk[due.tone])}>
                {due.long}
              </span>
            ) : (
              <span className="text-muted-foreground">No due date</span>
            )}
          </InfoLine>
          <InfoLine label="Reminders">
            {reminders.length ? (
              describeReminders(reminders)
            ) : (
              <span className="text-muted-foreground">None</span>
            )}
          </InfoLine>
          {st.description && (
            <InfoLine label="Note">
              <span className="whitespace-pre-wrap">{st.description}</span>
            </InfoLine>
          )}
          <InfoLine label="Added">
            {format(st._creationTime, 'd MMM yyyy, HH:mm')}
          </InfoLine>
        </dl>
      </HoverCardContent>
    </HoverCard>
  )
}
