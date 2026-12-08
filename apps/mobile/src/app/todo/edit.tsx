import { Text } from '@/components/typography'
import { format } from 'date-fns'
import { router, useLocalSearchParams } from 'expo-router'
import { CalendarCheck } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import { useRef } from 'react'
import type { TextInput as NativeTextInput } from 'react-native'
import { useObservable, useValue } from '@legendapp/state/react'
import { RECURRENCE_PRESETS } from '@todo/backend/convex/todos/recurrence'
import type { RecurrenceRule } from '@todo/backend/convex/todos/recurrence'
import { DueFields, dueArgument } from '@/components/date-fields'
import { ReminderField } from '@/components/reminder-field'
import { ListField } from '@/components/todos/list-field'
import { KeepAddingBar, useKeepAdding } from '@/components/todos/keep-adding'
import {
  reminderChoices,
  remindersOf,
  resolveReminders,
} from '@todo/backend/convex/notifications/reminderTimes'
import type { ReminderChoice } from '@todo/backend/convex/notifications/reminderTimes'
import type { Due } from '@/components/date-fields'
import {
  Button,
  Field,
  Caption,
  Segmented,
  SheetBody,
  SheetTitle,
} from '@/components/ui'
import { parseNaturalDate } from '@/lib/natural-date'
import { useTheme } from '@/lib/theme'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { planCreated$ } from '@/state/plan'
import { showToast } from '@/state/ui'
import type { Todo } from '@/types/global'

type Priority = Todo['priority']

/** The preset a rule matches, or 'custom' for a rule made on the web. */
function presetOf(rule: RecurrenceRule | undefined): string {
  if (!rule) return 'none'
  const match = RECURRENCE_PRESETS.find(
    (preset) =>
      preset.rule.freq === rule.freq &&
      preset.rule.interval === rule.interval &&
      (preset.rule.weekdays ?? []).join() === (rule.weekdays ?? []).join() &&
      !rule.until &&
      !rule.count,
  )
  return match?.label ?? 'custom'
}

/** Create a todo (in a list, the inbox, or on a day), or edit one. */
export default function EditTodo() {
  const params = useLocalSearchParams<{
    id?: string
    listId?: string
    date?: string
    /** Opened from the inbox: written now, filed to a list later. */
    capture?: string
    /** Opened from a plan slot, which takes the new todo. */
    plan?: string
  }>()
  const theme = useTheme()
  const todo = useLocalQuery('getTodo', { todoId: params.id ?? '' })
  const existing = useLocalQuery('GetAllSubtasks', { todoId: params.id ?? '' })
  const createTodo = useLocalMutation('createTodo')
  const updateTodo = useLocalMutation('updateTodo')
  const editing = !!params.id
  // A plan slot takes exactly one new todo, so that sheet always closes.
  const repeatable = !editing && !params.plan
  const keepAdding = useKeepAdding() && repeatable
  const titleInput = useRef<NativeTextInput>(null)

  const form$ = useObservable({
    title: todo?.title ?? '',
    due: {
      date: todo?.dueDate ?? params.date ?? '',
      time: todo?.dueTime ?? '',
    } as Due,
    priority: (todo?.priority ?? 'none') as Priority,
    /** Where a new todo is filed; '' is the inbox. */
    listId: params.listId ?? '',
    repeat: presetOf(todo?.recurrence),
    reminders: reminderChoices(
      todo ? remindersOf(todo) : [],
      todo?.dueDate,
      todo?.dueTime,
    ) as Array<ReminderChoice>,
    saving: false,
  })
  const title = useValue(form$.title)
  const due = useValue(form$.due)
  const repeat = useValue(form$.repeat)
  const saving = useValue(form$.saving)
  // "Call mum tomorrow at 6pm": offer the date written in the title.
  const detected = parseNaturalDate(title)
  const detectedDate = detected && format(detected.date, 'yyyy-MM-dd')
  // A day written without a time is due any time that day.
  const detectedTime =
    detected && (detected.hasTime ? format(detected.date, 'HH:mm') : '')
  const offerDetected =
    detected && (detectedDate !== due.date || detectedTime !== due.time)

  const save = async () => {
    const form = form$.peek()
    if (!form.title.trim() || form.saving) return
    const rule =
      form.repeat === 'custom'
        ? todo?.recurrence
        : RECURRENCE_PRESETS.find((preset) => preset.label === form.repeat)
            ?.rule
    const fields = {
      title: form.title,
      dueDate: dueArgument(form.due),
      priority: form.priority,
      recurrence: form.due.date ? rule : undefined,
      reminders: resolveReminders(
        form.reminders,
        form.due.date || null,
        form.due.time || null,
      ),
    }
    form$.saving.set(true)
    try {
      if (editing) await updateTodo({ todoId: params.id!, ...fields })
      else {
        const id = await createTodo({
          ...fields,
          listId: form.listId || undefined,
        })
        if (params.plan) planCreated$.set(id)
        if (keepAdding) {
          // Ready for the next one: same day, priority, reminders and list.
          form$.assign({ title: '', saving: false })
          titleInput.current?.focus()
          showToast(`Added “${fields.title.trim()}”`)
          return
        }
      }
      router.back()
    } catch (error) {
      form$.saving.set(false)
      showToast((error as Error).message, 'error')
    }
  }

  if (editing && !todo)
    return (
      <SheetBody>
        <SheetTitle
          eyebrow="Todo"
          title="This todo is gone"
          subtitle="It may have been deleted on another device."
        />
      </SheetBody>
    )

  return (
    <SheetBody stickyHeaderIndices={repeatable ? [0] : undefined}>
      {repeatable ? <KeepAddingBar /> : null}
      <SheetTitle
        eyebrow="Todo"
        title={editing ? 'Edit todo' : params.capture ? 'Capture' : 'New todo'}
        subtitle={
          editing && existing.progress.total > 0
            ? `${existing.progress.done}/${existing.progress.total} subtasks done`
            : params.capture
              ? 'Write a todo now and file it to a list later.'
              : 'Write a date in the title and it is picked up.'
        }
      />
      <Field
        value$={form$.title}
        label="Title"
        placeholder="Send the report tomorrow at 9"
        autoFocus={!editing}
        inputRef={titleInput}
        returnKeyType={keepAdding ? 'next' : 'done'}
        // Keeping on, Return adds it and leaves the keyboard up for the next.
        onSubmitEditing={keepAdding ? save : undefined}
        submitBehavior={keepAdding ? 'submit' : undefined}
        maxLength={1000}
      />
      {offerDetected && (
        <Pressable
          // The title stays as written; only the date is taken from it.
          onPress={() =>
            form$.due.set({ date: detectedDate!, time: detectedTime! })
          }
          className="flex-row items-center gap-2 self-start rounded-full bg-primary/10 px-3 py-2"
        >
          <CalendarCheck size={15} color={theme.primary} />
          <Text className="text-[13px] font-sans-semibold text-primary">
            Due{' '}
            {format(
              detected.date,
              detected.hasTime ? 'EEE d MMM, HH:mm' : 'EEE d MMM',
            )}{' '}
            — use “{detected.text}”
          </Text>
        </Pressable>
      )}
      <DueFields due$={form$.due} agenda />
      <ReminderField reminders$={form$.reminders} due={due} />
      {due.date ? (
        <View className="gap-3">
          <Caption className="uppercase tracking-widest">Repeats</Caption>
          <Segmented
            value$={form$.repeat}
            options={[
              { value: 'none', label: 'Never' },
              ...RECURRENCE_PRESETS.map((preset) => ({
                value: preset.label,
                label: preset.label,
              })),
              ...(repeat === 'custom'
                ? [{ value: 'custom', label: 'Custom' }]
                : []),
            ]}
          />
        </View>
      ) : null}
      <View className="gap-3">
        <Caption className="uppercase tracking-widest">Priority</Caption>
        <Segmented
          value$={form$.priority}
          options={[
            { value: 'none', label: 'None' },
            { value: 'low', label: 'Low', color: theme.low },
            { value: 'medium', label: 'Medium', color: theme.medium },
            { value: 'high', label: 'High', color: theme.destructive },
          ]}
        />
      </View>
      {!editing && <ListField value$={form$.listId} />}
      <Button
        label={editing ? 'Save changes' : 'Add todo'}
        disabled={!title.trim() || saving}
        onPress={save}
      />
    </SheetBody>
  )
}
