import { useState } from 'react'
import { addDays, format, parse } from 'date-fns'
import {
  SILENCE_PRESETS,
  SILENCE_UNITS,
  isSilenced,
  previewSilence,
} from '@todo/backend/convex/todos/silence'
import { toast } from 'sonner'
import { Leaf, MonthSheet } from './date-leaf'
import { Band, chipClasses } from './entry-fields'
import { EntrySlip, LineError, SlipActions } from './entry-slip'
import type {
  SilenceLength,
  SilenceUnit,
} from '@todo/backend/convex/todos/silence'
import type { Todo } from '@/types/global'
import { dateKey } from '@/lib/calendar-month'
import { useLocalMutation } from '@/state/hooks'
import { cn } from '@/lib/utils'

/** Ends a todo's silence early. */
export function useResumeTodo(todo: Todo) {
  const resume = useLocalMutation('resumeTodo')
  return () =>
    resume({ todoId: todo._id }).then(
      () => toast.success('Resumed'),
      (error: Error) => toast.error(error.message),
    )
}

/** How long to silence a repeating todo for. */
export function SilenceDialog({
  todo,
  open,
  onOpenChange,
}: {
  todo: Todo
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <EntrySlip
      open={open}
      onOpenChange={onOpenChange}
      label={isSilenced(todo) ? 'Change silence' : 'Silence'}
      destination={todo.title}
      description="Choose how long this repeating todo stays quiet. It returns on the next date of its pattern."
    >
      <SilenceForm todo={todo} onClose={() => onOpenChange(false)} />
    </EntrySlip>
  )
}

function CountInput({
  value,
  active,
  label,
  onChange,
}: {
  value: number
  active: boolean
  label: string
  onChange: (value: number) => void
}) {
  return (
    <input
      type="number"
      min={1}
      max={999}
      value={value}
      aria-label={label}
      onFocus={() => onChange(value)}
      onChange={(e) =>
        onChange(
          Math.min(999, Math.max(1, Math.floor(Number(e.target.value)) || 1)),
        )
      }
      className={cn(
        'h-7 w-14 rounded-sm border bg-card px-1.5 text-center font-mono text-sm tabular-nums',
        active ? 'border-foreground' : 'border-hairline text-muted-foreground',
      )}
    />
  )
}

function SilenceForm({ todo, onClose }: { todo: Todo; onClose: () => void }) {
  const silence = useLocalMutation('silenceTodo')
  const [length, setLength] = useState<SilenceLength>(() => {
    if (!isSilenced(todo)) return SILENCE_PRESETS[0].length
    const { until } = todo.silence
    return until ? { kind: 'until', date: until } : { kind: 'always' }
  })
  // Each band remembers its own choice while another one is tried.
  const [amount, setAmount] = useState(1)
  const [unit, setUnit] = useState<SilenceUnit>('weeks')
  const [count, setCount] = useState(1)
  const preview = previewSilence(todo, length)

  const forLength = (nextAmount: number, nextUnit: SilenceUnit) => {
    setAmount(nextAmount)
    setUnit(nextUnit)
    setLength({ kind: 'for', amount: nextAmount, unit: nextUnit })
  }
  const times = (next: number) => {
    setCount(next)
    setLength({ kind: 'times', count: next })
  }
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!preview.ok) return
    silence({ todoId: todo._id, length }).then(
      () => {
        toast.success(preview.text)
        onClose()
      },
      (error: Error) => toast.error(error.message),
    )
  }

  return (
    <form onSubmit={submit}>
      <Band label="Quick">
        <div className="flex flex-wrap gap-1.5">
          {SILENCE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                preset.length.kind === 'for' &&
                forLength(preset.length.amount, preset.length.unit)
              }
              className={chipClasses(
                JSON.stringify(preset.length) === JSON.stringify(length),
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </Band>
      <Band label="For">
        <div className="flex flex-wrap items-center gap-1.5">
          <CountInput
            label="How many"
            value={amount}
            active={length.kind === 'for'}
            onChange={(next) => forLength(next, unit)}
          />
          {SILENCE_UNITS.map((option) => (
            <button
              key={option.unit}
              type="button"
              onClick={() => forLength(amount, option.unit)}
              className={chipClasses(
                length.kind === 'for' && length.unit === option.unit,
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </Band>
      <Band label="Next">
        <div className="flex items-center gap-1.5">
          <CountInput
            label="How many times it would be due"
            value={count}
            active={length.kind === 'times'}
            onChange={times}
          />
          <button
            type="button"
            onClick={() => times(count)}
            className={chipClasses(length.kind === 'times')}
          >
            {count === 1 ? 'time it is due' : 'times it is due'}
          </button>
        </div>
      </Band>
      <Band label="Until">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            aria-expanded={length.kind === 'until'}
            onClick={() =>
              length.kind !== 'until' &&
              setLength({
                kind: 'until',
                date: dateKey(addDays(new Date(), 7)),
              })
            }
            className={chipClasses(length.kind === 'until')}
          >
            {length.kind === 'until'
              ? format(
                  parse(length.date, 'yyyy-MM-dd', new Date()),
                  'EEE d MMM yyyy',
                )
              : 'Pick a date'}
          </button>
          <button
            type="button"
            onClick={() => setLength({ kind: 'always' })}
            className={chipClasses(length.kind === 'always')}
          >
            I resume it
          </button>
        </div>
      </Band>
      <Leaf open={length.kind === 'until'}>
        {length.kind === 'until' && (
          <MonthSheet
            selected={parse(length.date, 'yyyy-MM-dd', new Date())}
            onSelect={(day) => setLength({ kind: 'until', date: dateKey(day) })}
          />
        )}
      </Leaf>
      <div
        aria-live="polite"
        className="border-t border-hairline px-4 py-3 text-sm"
      >
        {preview.ok ? preview.text : <LineError>{preview.text}</LineError>}
      </div>
      <SlipActions
        submitLabel="Silence"
        hint="to silence"
        onCancel={onClose}
        disabled={!preview.ok}
      />
    </form>
  )
}
