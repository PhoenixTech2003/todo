import { useRef, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { format, isValid, parse, startOfDay } from 'date-fns'
import { toast } from 'sonner'
import {
  Band,
  EntryMark,
  PRIORITY_SPINE,
  PriorityMargin,
  ReminderBand,
  WhenBands,
  dueArgument,
  reminderChoicesFor,
  remindersFor,
} from './entry-fields'
import {
  DateAwareTitleInput,
  NaturalDateSuggestion,
} from './date-aware-title-input'
import {
  EntryLine,
  LineError,
  NoteInput,
  SlipActions,
  submitOnModEnter,
  useKeepAdding,
} from './entry-slip'
import type z from 'zod'
import type { Id } from '@todo/backend/convex/_generated/dataModel'
import type { Priority } from './entry-fields'
import type { SubTask } from '@/types/global'
import type { ReminderChoice } from '@todo/backend/convex/notifications/reminderTimes'
import { useLocalMutation } from '@/state/hooks'
import { createSubtaskFormSchema } from '@/validation/create-subtask-form-schema'
import { useNaturalDueDate } from '@/hooks/use-natural-due-date'

/**
 * ── Writing a part ──
 *
 * A subtask is written on the same slip as the entry it belongs to: the same
 * ruled bands, the same live gutter, the same date read out of the title as
 * you type, the same priority in the margin. It carries no repetition — that
 * belongs to the entry above it.
 */

type SubtaskFormValues = z.input<typeof createSubtaskFormSchema>

interface SubtaskPayload {
  title: string
  description?: string
  dueDate?: string
  priority: Priority
  reminders: Array<number>
}

interface SubtaskSlipProps {
  defaultValues: SubtaskFormValues
  defaultPriority?: Priority
  defaultReminders?: Array<ReminderChoice>
  submitLabel: string
  messages: { loading: string; success: string; error: string }
  submit: (payload: SubtaskPayload) => Promise<unknown>
  onClose: () => void
  /** Offer the "keep adding" switch; only when creating. */
  repeatable?: boolean
}

function SubtaskSlip({
  defaultValues,
  defaultPriority = 'none',
  defaultReminders = [],
  submitLabel,
  messages,
  submit,
  onClose,
  repeatable = false,
}: SubtaskSlipProps) {
  const [keepAdding, setKeepAdding] = useKeepAdding()
  const keepOpen = repeatable && keepAdding
  const formRef = useRef<HTMLFormElement>(null)
  const [reminders, setReminders] = useState(defaultReminders)
  const [priority, setPriority] = useState(defaultPriority)
  const form = useForm({
    defaultValues,
    validators: {
      onSubmit: createSubtaskFormSchema,
    },
    onSubmit: (formData) => {
      const promise = submit({
        title: formData.value.title,
        description: formData.value.description || undefined,
        dueDate: dueArgument(formData.value.dueDate, formData.value.dueTime),
        priority,
        reminders: remindersFor(
          reminders,
          formData.value.dueDate,
          formData.value.dueTime,
        ),
      })

      toast.promise(promise, {
        loading: messages.loading,
        success: () => {
          if (keepOpen) {
            form.setFieldValue('title', '')
            form.setFieldValue('description', undefined)
            readTitle('')
            formRef.current
              ?.querySelector<HTMLInputElement>('[name="title"]')
              ?.focus()
          } else onClose()
          return messages.success
        },
        error: messages.error,
      })
    },
  })

  const { match, suggesting, readTitle, markManual, accept, dismiss } =
    useNaturalDueDate(
      (date, found) => {
        form.setFieldValue('dueDate', date && startOfDay(date))
        form.setFieldValue(
          'dueTime',
          date && found?.hasTime ? format(date, 'HH:mm') : undefined,
        )
      },
      { title: defaultValues.title, dueDate: defaultValues.dueDate },
    )

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault()
        form.handleSubmit()
      }}
      onKeyDown={submitOnModEnter(() => form.handleSubmit())}
    >
      <div className="relative max-h-[60vh] overflow-y-auto">
        <form.Subscribe
          selector={(state) => ({
            dueDate: state.values.dueDate,
            dueTime: state.values.dueTime,
          })}
          children={({ dueDate, dueTime }) => (
            <EntryLine
              spine={PRIORITY_SPINE[priority]}
              mark={<EntryMark date={dueDate} time={dueTime} />}
            >
              <form.Field
                name="title"
                children={(field) => {
                  const isInvalid =
                    field.state.meta.isTouched && !field.state.meta.isValid
                  return (
                    <>
                      <DateAwareTitleInput
                        id={field.name}
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onValueChange={(value) => {
                          field.handleChange(value)
                          readTitle(value)
                        }}
                        match={match}
                        aria-invalid={isInvalid}
                        aria-label="Title"
                        placeholder="What needs doing first?"
                        autoComplete="off"
                        autoFocus
                      />
                      {isInvalid && (
                        <LineError>A subtask needs a title.</LineError>
                      )}
                      {suggesting && match && (
                        <NaturalDateSuggestion
                          match={match}
                          onAccept={accept}
                          onDismiss={dismiss}
                        />
                      )}
                    </>
                  )
                }}
              />

              <form.Field
                name="description"
                children={(field) => (
                  <NoteInput
                    id={field.name}
                    name={field.name}
                    value={field.state.value ?? ''}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                )}
              />
            </EntryLine>
          )}
        />

        <form.Subscribe
          selector={(state) => ({
            dueDate: state.values.dueDate,
            dueTime: state.values.dueTime,
          })}
          children={({ dueDate, dueTime }) => (
            <WhenBands
              due={dueDate}
              onDueChange={(date) => {
                markManual()
                form.setFieldValue('dueDate', date)
              }}
              time={dueTime}
              onTimeChange={(time) => {
                markManual()
                form.setFieldValue('dueTime', time)
              }}
              onRecurrenceChange={() => undefined}
              withRepeat={false}
            />
          )}
        />

        <form.Subscribe
          selector={(state) => ({
            dueDate: state.values.dueDate,
            dueTime: state.values.dueTime,
          })}
          children={({ dueDate, dueTime }) => (
            <ReminderBand
              due={dueDate}
              time={dueTime}
              value={reminders}
              onChange={setReminders}
            />
          )}
        />

        <Band label="Priority">
          <PriorityMargin
            name="subtask-priority"
            value={priority}
            onChange={setPriority}
          />
        </Band>
      </div>

      <form.Subscribe
        selector={(state) => [state.isSubmitting, state.isSubmitSuccessful]}
        children={([isSubmitting, isSubmitSuccessful]) => (
          <SlipActions
            submitLabel={submitLabel}
            hint="to save"
            onCancel={onClose}
            keepAdding={
              repeatable
                ? { on: keepAdding, onChange: setKeepAdding }
                : undefined
            }
            disabled={isSubmitting && !isSubmitSuccessful}
          />
        )}
      />
    </form>
  )
}

export function CreateSubtaskForm({
  todoId,
  setCreateDialogIsOpen,
}: {
  todoId: Id<'todos'>
  setCreateDialogIsOpen: (value: boolean) => void
}) {
  const addSubtask = useLocalMutation('addSubTask')

  return (
    <SubtaskSlip
      defaultValues={{ title: '' }}
      submitLabel="Add subtask"
      messages={{
        loading: 'Adding the subtask…',
        success: 'Subtask added',
        error: 'The subtask could not be added. Try again.',
      }}
      submit={(payload) => addSubtask({ todoId, ...payload })}
      repeatable
      onClose={() => setCreateDialogIsOpen(false)}
    />
  )
}

/** A stored subtask carries its date as wall-clock strings; the slip wants a Date. */
function subtaskDueDate(subtask: SubTask) {
  if (!subtask.dueDate) return undefined
  const parsed = parse(subtask.dueDate, 'yyyy-MM-dd', new Date())
  return isValid(parsed) ? parsed : undefined
}

export function UpdateSubtaskForm({
  subtask,
  setUpdateDialogIsOpen,
}: {
  subtask: SubTask
  setUpdateDialogIsOpen: (value: boolean) => void
}) {
  const updateSubtask = useLocalMutation('updateSubTask')

  return (
    <SubtaskSlip
      defaultValues={{
        title: subtask.title,
        description: subtask.description,
        dueDate: subtaskDueDate(subtask),
        dueTime: subtask.dueDate ? subtask.dueTime || undefined : undefined,
      }}
      defaultPriority={subtask.priority ?? 'none'}
      defaultReminders={reminderChoicesFor(subtask)}
      submitLabel="Save subtask"
      messages={{
        loading: 'Saving the subtask…',
        success: 'Subtask updated',
        error: 'The subtask could not be saved. Try again.',
      }}
      submit={(payload) =>
        updateSubtask({ subTaskId: subtask._id, ...payload })
      }
      onClose={() => setUpdateDialogIsOpen(false)}
    />
  )
}
