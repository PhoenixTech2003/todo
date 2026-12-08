import { useRef, useState } from 'react'
import { useForm } from '@tanstack/react-form'
import { toast } from 'sonner'
import { format, setHours, setMinutes, startOfDay } from 'date-fns'
import {
  Band,
  EntryMark,
  PRIORITY_SPINE,
  PriorityMargin,
  ReminderBand,
  WhenBands,
  dueArgument,
  remindersFor,
} from './entry-fields'
import {
  DateAwareTitleInput,
  NaturalDateSuggestion,
} from './date-aware-title-input'
import { ListSelect } from './list-select'
import {
  EntryLine,
  LineError,
  SlipActions,
  submitOnModEnter,
  useKeepAdding,
} from './entry-slip'
import type z from 'zod'
import type { Id } from '@todo/backend/convex/_generated/dataModel'
import type { ReminderChoice } from '@todo/backend/convex/notifications/reminderTimes'
import { useLocalMutation } from '@/state/hooks'
import { createTodoFormSchema } from '@/validation/create-todo-form-schema'
import { useNaturalDueDate } from '@/hooks/use-natural-due-date'

interface CreateTodoFormProps {
  listId?: Id<'lists'>
  /** The day the slip was opened on, e.g. from the calendar. */
  defaultDue?: Date
  /** Show a List band so the entry can be filed anywhere, not just here. */
  chooseList?: boolean
  setCreateDialogIsOpen: (value: boolean) => void
  /** Called with the new todo's ID once it is added. */
  onCreated?: (todoId: string) => void
}

export function CreateTodoForm({
  listId,
  defaultDue,
  chooseList = false,
  setCreateDialogIsOpen,
  onCreated,
}: CreateTodoFormProps) {
  const addTodo = useLocalMutation('createTodo')

  const defaultValues: z.input<typeof createTodoFormSchema> = {
    title: '',
    priority: 'none',
    dueDate: defaultDue,
  }

  const [reminders, setReminders] = useState<Array<ReminderChoice>>([])
  // A plan slot takes exactly one new todo, so it always closes.
  const [keepAdding, setKeepAdding] = useKeepAdding()
  const keepOpen = keepAdding && !onCreated
  const formRef = useRef<HTMLFormElement>(null)
  const [destination, setDestination] = useState<Id<'lists'> | undefined>(
    listId,
  )
  const form = useForm({
    defaultValues,

    validators: {
      onSubmit: createTodoFormSchema,
    },
    onSubmit: (formData) => {
      const title = cleanTitle(formData.value.title)
      const addTodoPromise = addTodo({
        listId: destination,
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
      toast.promise(addTodoPromise, {
        loading: 'Adding your todo…',
        success: (todoId) => {
          if (keepOpen) {
            // Ready for the next line: same day, priority and list.
            form.setFieldValue('title', '')
            readTitle('')
            formRef.current
              ?.querySelector<HTMLInputElement>('[name="title"]')
              ?.focus()
          } else setCreateDialogIsOpen(false)
          if (todoId) onCreated?.(todoId)
          return `"${title}" added`
        },
        error: 'The todo could not be added. Try again.',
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
  } = useNaturalDueDate((date, found) => {
    // On a slip opened on a day, "at 9" keeps that day; dropping the phrase
    // goes back to it.
    const due =
      defaultDue && (!date || !found?.hasDay)
        ? date
          ? setMinutes(setHours(defaultDue, date.getHours()), date.getMinutes())
          : defaultDue
        : date
    form.setFieldValue('dueDate', due && startOfDay(due))
    form.setFieldValue(
      'dueTime',
      due && found?.hasTime ? format(due, 'HH:mm') : undefined,
    )
    // A rule with nothing to repeat from is no rule at all.
    if (!due) form.setFieldValue('recurrence', undefined)
  })

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault()
        form.handleSubmit()
      }}
      onKeyDown={submitOnModEnter(() => form.handleSubmit())}
    >
      {/* A leaf can make the slip taller than the screen; the bands scroll and
          the actions stay put. */}
      <div className="relative max-h-[60vh] overflow-y-auto">
        {/* ── The line being written ──
          The margin takes the priority you choose and the gutter shows the
          mark this entry will carry, so the form reads as the row it becomes. */}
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

        {chooseList && (
          <Band label="List">
            <ListSelect value={destination} onChange={setDestination} />
          </Band>
        )}
      </div>

      <form.Subscribe
        selector={(state) => [state.isSubmitting, state.isSubmitSuccessful]}
        children={([isSubmitting, isSubmitSuccessful]) => (
          <SlipActions
            submitLabel="Add todo"
            hint="to add"
            onCancel={() => setCreateDialogIsOpen(false)}
            keepAdding={
              onCreated
                ? undefined
                : { on: keepAdding, onChange: setKeepAdding }
            }
            disabled={isSubmitting && !isSubmitSuccessful}
          />
        )}
      />
    </form>
  )
}
