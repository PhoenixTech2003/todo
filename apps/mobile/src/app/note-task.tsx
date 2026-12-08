import { Text } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import { Bell, NotebookPen, Repeat, SendHorizontal } from 'lucide-react-native'
import { View } from 'react-native'
import { useState } from 'react'
import { describeRecurrence } from '@todo/backend/convex/todos/recurrence'
import { describeReminders } from '@todo/backend/convex/notifications/reminderTimes'
import { bySubtaskOrder } from '@todo/backend/convex/todos/order'
import type { ReactNode } from 'react'
import type { NoteTaskDetails } from '@/components/todos/use-note-task'
import { useNoteTask } from '@/components/todos/use-note-task'
import {
  PriorityChip,
  TaskCard,
  TaskChip,
  gutterColor,
} from '@/components/todos/todo-row'
import { Skeleton } from '@/components/paging'
import {
  Button,
  Caption,
  Docket,
  DocketEmpty,
  DocketHeader,
  SheetBody,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { gutterTime } from '@/lib/todo-time'
import { priorityColor, useTheme } from '@/lib/theme'
import { showToast } from '@/state/ui'

function Particular({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <View className="flex-row items-baseline gap-3 border-b border-hairline py-4">
      <Caption className="w-20 uppercase tracking-widest">{label}</Caption>
      <View className="flex-1">{children}</View>
    </View>
  )
}

/** A tick that only shows: Notes owns this task until it is transferred. */
function Tick({ checked, size = 24 }: { checked: boolean; size?: number }) {
  const theme = useTheme()
  return (
    <View
      accessible={false}
      className="items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size / 4,
        borderWidth: checked ? 0 : 1.5,
        borderColor: theme.controlBorder,
        backgroundColor: checked ? theme.primary : theme.card,
        opacity: checked ? 1 : 0.7,
      }}
    >
      {checked && (
        <Text
          style={{
            color: theme.primaryForeground,
            fontSize: size * 0.62,
            fontWeight: '800',
          }}
        >
          ✓
        </Text>
      )}
    </View>
  )
}

/**
 * A brainstorming task still in Notes, laid out like a todo's sheet. It can't
 * be changed here; transferring it makes it a todo.
 */
export default function NoteTaskSheet() {
  const { noteId, entryId } = useLocalSearchParams<{
    noteId: string
    entryId: string
  }>()
  const { loaded, transfer } = useNoteTask(noteId, entryId)

  // One sheet body throughout: the native sheet ties its drag-to-close to the
  // scroller it finds on opening, so swapping the body once Notes answers
  // would leave the sheet unable to be dragged down.
  return (
    <SheetBody>
      {loaded.status === 'loading' ? (
        <Loading />
      ) : loaded.status === 'error' || !loaded.details ? (
        <Gone message={loaded.status === 'error' ? loaded.message : null} />
      ) : (
        <LoadedNoteTask details={loaded.details} transfer={transfer} />
      )}
    </SheetBody>
  )
}

function Loading() {
  return (
    <>
      <View
        className="gap-3"
        accessibilityLabel="Loading the task from Notes"
        accessibilityRole="progressbar"
      >
        <Skeleton width="80%" height={30} radius={8} />
        <Skeleton width="45%" height={22} radius={8} />
      </View>
      <Skeleton width="100%" height={52} radius={16} />
      <Skeleton width="100%" height={96} radius={24} />
      <Skeleton width="100%" height={220} radius={24} />
    </>
  )
}

/** Notes could not be reached (with its message), or the task has left it. */
function Gone({ message }: { message: string | null }) {
  return (
    <>
      <Text className="text-lg font-sans-semibold text-foreground">
        {message !== null
          ? 'Notes could not be reached'
          : 'This task is no longer in Notes'}
      </Text>
      <Text className="text-sm text-muted-foreground">
        {message ?? 'It may have been transferred, ticked off or deleted.'}
      </Text>
    </>
  )
}

function LoadedNoteTask({
  details: { noteTitle, link, task },
  transfer,
}: {
  details: NoteTaskDetails
  transfer: () => Promise<null>
}) {
  const theme = useTheme()
  const [sending, setSending] = useState(false)
  const due = gutterTime(task.dueDate || undefined, task.dueTime || undefined)
  const place = link ? link.listTitle : 'the inbox'
  const subtasks = task.subtasks
    .filter((subtask) => subtask.title.trim())
    .sort(bySubtaskOrder)
  const done = subtasks.filter((subtask) => subtask.completed).length
  const accent =
    task.priority === 'none'
      ? theme.mutedForeground
      : priorityColor(theme, task.priority)

  const handleTransfer = () => {
    setSending(true)
    transfer().then(
      () => {
        router.back()
        showToast(`“${task.title}” transferred to ${place}`)
      },
      (error: unknown) => {
        setSending(false)
        showToast(
          error instanceof Error &&
            'data' in error &&
            typeof error.data === 'string'
            ? error.data
            : 'This task could not be transferred.',
          'error',
        )
      },
    )
  }

  return (
    <>
      <View className="gap-3">
        <View className="flex-row items-start gap-3">
          <View
            className="mt-0.5 size-[30px] items-center justify-center rounded-[9px]"
            style={{ backgroundColor: `${accent}1f` }}
          >
            <NotebookPen size={16} color={accent} />
          </View>
          <Text className="flex-1 text-[28px] font-sans-semibold leading-9 tracking-tight text-foreground">
            {task.title}
          </Text>
          <Text
            className="pt-1.5 font-sans-semibold text-sm"
            style={{ color: gutterColor(theme, due.tone) }}
          >
            {due.short}
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          <TaskChip icon={NotebookPen} label="Not transferred" />
          <TaskChip
            label={noteTitle || 'Untitled'}
            accessibilityLabel={`From the note ${noteTitle || 'Untitled'}`}
            maxWidth={180}
          />
          {task.priority !== 'none' && (
            <PriorityChip priority={task.priority} accent={accent} />
          )}
          {task.recurrence && (
            <TaskChip
              icon={Repeat}
              label={describeRecurrence(task.recurrence)}
              maxWidth={180}
            />
          )}
        </View>
      </View>

      <View className="gap-2">
        <Button
          label={sending ? 'Transferring…' : `Transfer to ${place}`}
          icon={SendHorizontal}
          disabled={sending}
          onPress={handleTransfer}
        />
        <Caption className="text-center">
          This task lives in Notes. Transfer it to edit, focus on or plan it
          here.
        </Caption>
      </View>

      <View className="gap-1 rounded-[24px] border border-hairline bg-card px-5 py-4">
        <Caption className="uppercase tracking-widest">Description</Caption>
        <Text
          className={cn(
            'text-[15px] leading-6',
            task.description.trim()
              ? 'text-foreground'
              : 'text-muted-foreground',
          )}
        >
          {task.description.trim() || 'No description'}
        </Text>
      </View>

      <View className="rounded-[24px] border border-hairline bg-card px-5">
        <Particular label="Due">
          <Text
            className={cn(
              'text-sm',
              task.dueDate ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {task.dueDate ? due.long : 'No due date'}
          </Text>
        </Particular>
        <Particular label="Remind">
          <View className="flex-row items-center gap-2">
            <Bell
              size={14}
              color={
                task.reminders.length ? theme.primary : theme.mutedForeground
              }
            />
            <Text
              className={cn(
                'text-sm',
                task.reminders.length
                  ? 'text-foreground'
                  : 'text-muted-foreground',
              )}
            >
              {task.reminders.length
                ? describeReminders(task.reminders)
                : 'No reminder'}
            </Text>
          </View>
        </Particular>
        <Particular label="Repeats">
          <Text className="text-sm text-foreground">
            {task.recurrence ? describeRecurrence(task.recurrence) : 'Never'}
          </Text>
        </Particular>
        <Particular label="Priority">
          <View className="flex-row items-center gap-2">
            <View
              className="h-3 w-[3px] rounded-full"
              style={{ backgroundColor: priorityColor(theme, task.priority) }}
            />
            <Text className="text-sm capitalize text-foreground">
              {task.priority === 'none' ? 'Unset' : task.priority}
            </Text>
          </View>
        </Particular>
        <Particular label="Goes to">
          <Text className="text-sm text-foreground">
            {link ? `${link.workspaceTitle} / ${link.listTitle}` : 'Inbox'}
          </Text>
        </Particular>
      </View>

      <Docket>
        <DocketHeader
          label="Subtasks"
          count={subtasks.length ? done : undefined}
        />
        {subtasks.length > 0 && (
          <View className="mb-3 h-1 bg-sunken">
            <View
              className="h-full bg-primary"
              style={{ width: `${(done / subtasks.length) * 100}%` }}
            />
          </View>
        )}
        {subtasks.length === 0 ? (
          <DocketEmpty>No subtasks in this task.</DocketEmpty>
        ) : (
          subtasks.map((subtask) => (
            <TaskCard
              key={subtask.entryId}
              check={<Tick checked={subtask.completed} />}
              title={subtask.title}
              done={subtask.completed}
              due={{
                date: subtask.dueDate || undefined,
                time: subtask.dueTime || undefined,
              }}
              meta={
                (subtask.priority && subtask.priority !== 'none') ||
                (subtask.reminders.length > 0 && !subtask.completed) ? (
                  <>
                    {subtask.priority && subtask.priority !== 'none' && (
                      <PriorityChip
                        priority={subtask.priority}
                        accent={
                          subtask.completed
                            ? theme.mutedForeground
                            : priorityColor(theme, subtask.priority)
                        }
                      />
                    )}
                    {subtask.reminders.length > 0 && !subtask.completed && (
                      <TaskChip
                        icon={Bell}
                        label={describeReminders(subtask.reminders)}
                        color={theme.primary}
                      />
                    )}
                  </>
                ) : undefined
              }
            />
          ))
        )}
      </Docket>
    </>
  )
}
