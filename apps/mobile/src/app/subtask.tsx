import { router, useLocalSearchParams } from 'expo-router'
import { Trash2 } from 'lucide-react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { DueFields, dueArgument } from '@/components/date-fields'
import { ReminderField } from '@/components/reminder-field'
import {
  reminderChoices,
  remindersOf,
  resolveReminders,
} from '@todo/backend/convex/notifications/reminderTimes'
import type { ReminderChoice } from '@todo/backend/convex/notifications/reminderTimes'
import type { Due } from '@/components/date-fields'
import { Button, Field, SheetBody, SheetTitle } from '@/components/ui'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { showToast } from '@/state/ui'

/** A subtask carries the same particulars a todo does: title, note, due date. */
export default function EditSubtask() {
  const params = useLocalSearchParams<{
    todoId: string
    id?: string
    /** Prefills the title, from the inline quick-add. */
    title?: string
  }>()
  const { todoId, id } = params
  const parent = useLocalQuery('getTodo', { todoId })
  const subtask = useLocalQuery('GetAllSubtasks', { todoId }).subtasks.find(
    (s) => s._id === id,
  )
  const add = useLocalMutation('addSubTask')
  const update = useLocalMutation('updateSubTask')
  const remove = useLocalMutation('deleteSubTask')
  const form$ = useObservable({
    title: subtask?.title ?? params.title ?? '',
    description: subtask?.description ?? '',
    due: { date: subtask?.dueDate ?? '', time: subtask?.dueTime ?? '' } as Due,
    reminders: reminderChoices(
      subtask ? remindersOf(subtask) : [],
      subtask?.dueDate,
      subtask?.dueTime,
    ) as Array<ReminderChoice>,
  })
  const title = useValue(form$.title)
  const due = useValue(form$.due)
  const fail = (error: Error) => showToast(error.message, 'error')

  const save = () => {
    const form = form$.peek()
    const fields = {
      title: form.title,
      description: form.description.trim() || undefined,
      dueDate: dueArgument(form.due),
      reminders: resolveReminders(
        form.reminders,
        form.due.date || null,
        form.due.time || null,
      ),
    }
    const done = () => router.back()
    if (id)
      update({ subTaskId: id, ...fields })
        .then(done)
        .catch(fail)
    else
      add({ todoId, ...fields })
        .then(done)
        .catch(fail)
  }

  return (
    <SheetBody>
      <SheetTitle
        eyebrow="Subtask"
        title={id ? 'Edit subtask' : 'New subtask'}
        subtitle={parent?.title}
      />
      <Field
        value$={form$.title}
        label="Title"
        placeholder="One concrete step"
        autoFocus={!id}
      />
      <Field
        value$={form$.description}
        label="Note"
        placeholder="Optional"
        multiline
        className="min-h-16"
        textAlignVertical="top"
      />
      <DueFields due$={form$.due} />
      <ReminderField reminders$={form$.reminders} due={due} />
      <Button
        label={id ? 'Save changes' : 'Add subtask'}
        disabled={!title.trim()}
        onPress={save}
      />
      {id ? (
        <Button
          label="Delete subtask"
          icon={Trash2}
          variant="ghost"
          onPress={() =>
            remove({ subTaskId: id })
              .then(() => router.back())
              .catch(fail)
          }
        />
      ) : null}
    </SheetBody>
  )
}
