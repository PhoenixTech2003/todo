import { createContext, useCallback, useContext, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useFocus } from './use-focus'
import type { TimerTask } from '@todo/backend/convex/pomodoro/timer'
import type { ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

type Choose = (task: TimerTask, then: (planDate?: string) => void) => void

const Context = createContext<{
  startFocus: (task?: TimerTask) => void
  chooseTask: Choose
}>({ startFocus: () => {}, chooseTask: () => {} })

/** Starts a pomodoro on a task and opens the timer. */
export const useStartFocus = () => useContext(Context).startFocus
/** Calls back once a task is chosen, asking first about the first 3 hours. */
export const useChooseTask = () => useContext(Context).chooseTask

export function StartFocusProvider({ children }: { children: ReactNode }) {
  const { start, deep, today } = useFocus()
  const navigate = useNavigate()
  const [asking, setAsking] = useState<{
    task: TimerTask
    then: (planDate?: string) => void
  }>()
  const chooseTask = useCallback<Choose>(
    (task, then) => {
      // Only the day's first-3-hours task asks anything.
      if (deep?.taskId === task.id) setAsking({ task, then })
      else then()
    },
    [deep?.taskId],
  )
  const startFocus = useCallback(
    (task?: TimerTask) => {
      const begin = (planDate?: string) => {
        void start({ task, planDate })
        void navigate({ to: '/focus' })
      }
      if (task) chooseTask(task, begin)
      else begin()
    },
    [start, navigate, chooseTask],
  )
  return (
    <Context.Provider value={{ startFocus, chooseTask }}>
      {children}
      <AlertDialog
        open={!!asking}
        onOpenChange={(open) => !open && setAsking(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Track this against your first 3 hours?
            </AlertDialogTitle>
            <AlertDialogDescription>
              “{asking?.task.title}” is today’s first-3-hours task.{' '}
              {deep &&
                (deep.left
                  ? `You've done ${deep.done} of ${deep.target} pomodoros, with ${deep.left} left.`
                  : `You've already reached all ${deep.target} pomodoros.`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => asking?.then()}>
              Just this task
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => asking?.then(today)}>
              Track it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Context.Provider>
  )
}
