// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SilenceDialog } from './silence-dialog'
import type { Todo } from '@/types/global'

const { silence } = vi.hoisted(() => ({ silence: vi.fn() }))
vi.mock('@/state/hooks', () => ({ useLocalMutation: () => silence }))

beforeEach(() => silence.mockReset().mockResolvedValue(undefined))
afterEach(cleanup)

// Repeats every Monday.
const todo = {
  _id: 'bins',
  title: 'Bins',
  status: 'pending',
  dueDate: '2099-01-05',
  recurrence: { freq: 'weekly', interval: 1 },
} as unknown as Todo

const open = () =>
  render(<SilenceDialog todo={todo} open onOpenChange={vi.fn()} />)
const press = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))

it('offers every way to say how long, and says when it is back', () => {
  open()
  fireEvent.change(screen.getByLabelText('How many'), {
    target: { value: '10' },
  })
  press('Days')
  expect(screen.getByText(/Next due Mon 5 Jan 2099/)).toBeTruthy()
  press('Silence')
  expect(silence).toHaveBeenLastCalledWith({
    todoId: 'bins',
    length: { kind: 'for', amount: 10, unit: 'days' },
  })
  fireEvent.change(screen.getByLabelText('How many times it would be due'), {
    target: { value: '3' },
  })
  expect(screen.getByText(/Next due Mon 26 Jan 2099/)).toBeTruthy()
  press('I resume it')
  press('Silence')
  expect(silence).toHaveBeenLastCalledWith({
    todoId: 'bins',
    length: { kind: 'always' },
  })
})

it('will not silence until a day that has passed', () => {
  open()
  press('Pick a date')
  fireEvent.click(screen.getByLabelText(/previous month/i))
  fireEvent.click(screen.getAllByRole('gridcell')[0])
  expect(screen.getByText('Pick a day after today')).toBeTruthy()
  const submit = screen.getByRole<HTMLButtonElement>('button', {
    name: 'Silence',
  })
  expect(submit.disabled).toBe(true)
})
