import { useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { toast } from 'sonner'
import { format, parse, startOfDay } from 'date-fns'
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
  SlipActions,
  submitOnModEnter,
} from './entry-slip'
import type z from 'zod'
import type { ReminderChoice } from '@todo/backend/convex/notifications/reminderTimes'
import type { Todo } from '@/types/global'
import { useLocalMutation } from '@/state/hooks'
import { createTodoFormSchema } from '@/validation/create-todo-form-schema'
import { useNaturalDueDate } from '@/hooks/use-natural-due-date'

interface UpdateTodoFormProps {
  todo: Todo
  setUpdateDialogIsOpen: (value: boolean) => void
}

export function UpdateTodoForm({
  todo,
  setUpdateDialogIsOpen,
}: UpdateTodoFormProps) {
  const updateTodo = useLocalMutation('updateTodo')
  // A todo with no due date stays without one — the picker opens empty rather
  // than silently proposing today.
  const parsedDate = todo.dueDate
    ? parse(todo.dueDate, 'yyyy-MM-dd', new Date())
    : undefined
  const defaultValues: z.input<typeof createTodoFormSchema> = {
    title: todo.title,
    dueDate: parsedDate,
    dueTime: todo.dueDate ? todo.dueTime || undefined : undefined,
    recurrence: todo.recurrence,
    priority: todo.priority,
  }

  const [reminders, setReminders] = useState<Array<ReminderChoice>>(
    reminderChoicesFor(todo),
  )
  const form = useForm({
    defaultValues,

    validators: {
      onSubmit: createTodoFormSchema,
    },
    onSubmit: (formData) => {
      const title = cleanTitle(formData.value.title)

      const updateTodoPromise = updateTodo({
        todoId: todo._id,
        title,
        dueDate: dueArgument(formData.value.dueDate, formData.value.dueTime),
        priority: formData.value.priority,
        recurrence: formData.value.recurrence,
        reminders: remindersFor(
          reminders,
          formData.value.dueDate,
          formData.value.dueTime,
        ),
      })
      toast.promise(updateTodoPromise, {
        loading: 'Saving your changes…',
        success: () => {
          setUpdateDialogIsOpen(false)
          return `"${title}" updated`
        },
        error: 'The todo could not be updated. Try again.',
      })
    },
  })

  const {
    match: naturalDateMatch,
    suggesting,
    readTitle,
    markManual,
    accept,
    dismiss,
    cleanTitle,
  } = useNaturalDueDate(
    (date, found) => {
      form.setFieldValue('dueDate', date && startOfDay(date))
      form.setFieldValue(
        'dueTime',
        date && found?.hasTime ? format(date, 'HH:mm') : undefined,
      )
      // A rule with nothing to repeat from is no rule at all.
      if (!date) form.setFieldValue('recurrence', undefined)
    },
    { title: todo.title, dueDate: parsedDate },
  )

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        form.handleSubmit()
      }}
      onKeyDown={submitOnModEnter(() => form.handleSubmit())}
    >
      {/* A leaf can make the slip taller than the screen; the bands scroll and
          the actions stay put. */}
      <div className="relative max-h-[60vh] overflow-y-auto">
        <form.Subscribe
          selector={(state) => ({
            priority: state.values.priority,
            dueDate: state.values.dueDate,
            dueTime: state.values.dueTime,
          })}
          children={({ priority, dueDate, dueTime }) => (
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
                        match={naturalDateMatch}
                        aria-invalid={isInvalid}
                        aria-label="Title"
                        placeholder="Write the next line"
                        autoComplete="off"
                        autoFocus
                      />
                      {isInvalid && (
                        <LineError>A todo needs a title.</LineError>
                      )}
                      {suggesting && naturalDateMatch && (
                        <NaturalDateSuggestion
                          match={naturalDateMatch}
                          onAccept={accept}
                          onDismiss={dismiss}
                        />
                      )}
                    </>
                  )
                }}
              />
            </EntryLine>
          )}
        />

        <form.Subscribe
          selector={(state) => ({
            dueDate: state.values.dueDate,
            dueTime: state.values.dueTime,
            recurrence: state.values.recurrence,
          })}
          children={({ dueDate, dueTime, recurrence }) => (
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
              recurrence={recurrence}
              onRecurrenceChange={(rule) =>
                form.setFieldValue('recurrence', rule)
              }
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

        <form.Field
          name="priority"
          children={(field) => (
            <Band label="Priority">
              <PriorityMargin
                value={field.state.value}
                onChange={(priority) => field.handleChange(priority)}
              />
            </Band>
          )}
        />
      </div>

      <form.Subscribe
        selector={(state) => [state.isSubmitting, state.isSubmitSuccessful]}
        children={([isSubmitting, isSubmitSuccessful]) => (
          <SlipActions
            submitLabel="Save changes"
            hint="to save"
            onCancel={() => setUpdateDialogIsOpen(false)}
            disabled={isSubmitting && !isSubmitSuccessful}
          />
        )}
      />
    </form>
  )
}
