import { Text } from '@/components/typography'
import { router, useLocalSearchParams } from 'expo-router'
import { Check, NotebookPen, SendHorizontal } from 'lucide-react-native'
import { ActivityIndicator, View } from 'react-native'
import { useState } from 'react'
import { describeRecurrence } from '@todo/backend/convex/todos/recurrence'
import { describeReminders } from '@todo/backend/convex/notifications/reminderTimes'
import type { ReactNode } from 'react'
import type { NoteTaskDetails } from '@/components/todos/use-note-task'
import { useNoteTask } from '@/components/todos/use-note-task'
import { gutterColor } from '@/components/todos/todo-row'
import { Button, Caption, Docket, DocketHeader, SheetBody } from '@/components/ui'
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

/**
 * A brainstorming task still in Notes, laid out like a todo's sheet. It can't
 * be changed here; transferring it makes it a todo.
 */
export default function NoteTaskSheet() {
  const { noteId, entryId } = useLocalSearchParams<{
    noteId: string
    entryId: string
  }>()
  const theme = useTheme()
  const { loaded, transfer } = useNoteTask(noteId, entryId)

  if (loaded.status === 'loading')
    return (
      <SheetBody>
        <ActivityIndicator color={theme.mutedForeground} />
      </SheetBody>
    )
  if (loaded.status === 'error' || !loaded.details)
    return (
      <SheetBody>
        <Text className="text-lg font-sans-semibold text-foreground">
          {loaded.status === 'error'
            ? 'Notes could not be reached'
            : 'This task is no longer in Notes'}
        </Text>
        <Text className="text-sm text-muted-foreground">
          {loaded.status === 'error'
            ? loaded.message
            : 'It may have been transferred, ticked off or deleted.'}
        </Text>
      </SheetBody>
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
  const theme = useTheme()
  const [sending, setSending] = useState(false)
  const due = gutterTime(task.dueDate || undefined, task.dueTime || undefined)
  const place = link ? link.listTitle : 'the inbox'
  const subtasks = task.subtasks.filter((subtask) => subtask.title.trim())
  const done = subtasks.filter((subtask) => subtask.completed).length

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
    <SheetBody>
      <View className="flex-row items-start gap-3">
        <View className="pt-2">
          <NotebookPen
            size={22}
            color={
              task.priority === 'none'
                ? theme.mutedForeground
                : priorityColor(theme, task.priority)
            }
          />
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
      <Caption numberOfLines={1}>Notes / {noteTitle || 'Untitled'}</Caption>
      <Button
        label={sending ? 'Transferring…' : `Transfer to ${place}`}
        icon={SendHorizontal}
        disabled={sending}
        onPress={handleTransfer}
      />

      <View className="rounded-[24px] border border-hairline bg-card px-5 py-4">
        <Caption className="mb-2 uppercase tracking-widest">Description</Caption>
        <Text
          className={cn(
            'text-[15px] leading-6',
            task.description.trim()
              ? 'text-foreground'
              : 'text-muted-foreground',
          )}
        >
          {task.description.trim() || 'No description.'}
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
              : 'None'}
          </Text>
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
        <Particular label="Status">
          <Text className="text-sm text-muted-foreground">
            In Notes, not transferred
          </Text>
        </Particular>
        <Particular label="List">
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
        {subtasks.length === 0 ? (
          <Text className="px-4 py-4 text-sm text-muted-foreground">
            No subtasks.
          </Text>
        ) : (
          subtasks.map((subtask) => (
            <View
              key={subtask.entryId}
              className="flex-row items-center gap-3 px-4 py-2.5"
            >
              <View
                className="size-5 items-center justify-center rounded-md border"
                style={{
                  borderColor: subtask.completed
                    ? theme.primary
                    : theme.hairline,
                  backgroundColor: subtask.completed
                    ? theme.primary
                    : 'transparent',
                }}
              >
                {subtask.completed && (
                  <Check size={13} strokeWidth={3.5} color={theme.background} />
                )}
              </View>
              <Text
                className="flex-1 text-[15px]"
                style={{
                  color: subtask.completed
                    ? theme.mutedForeground
                    : theme.foreground,
                  textDecorationLine: subtask.completed
                    ? 'line-through'
                    : 'none',
                }}
              >
                {subtask.title}
              </Text>
            </View>
          ))
        )}
      </Docket>
    </SheetBody>
  )
}
