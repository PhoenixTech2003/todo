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

const Context = createContext<(task?: TimerTask) => void>(() => {})

/** Starts a pomodoro, asking first about a task from today's first 3 hours. */
export const useStartFocus = () => useContext(Context)

export function StartFocusProvider({ children }: { children: ReactNode }) {
  const { start, deep, today } = useFocus()
  const navigate = useNavigate()
  const [asking, setAsking] = useState<TimerTask>()
  const begin = useCallback(
    (task?: TimerTask, planDate?: string) => {
      void start({ task, planDate })
      void navigate({ to: '/focus' })
    },
    [start, navigate],
  )
  const startFocus = useCallback(
    (task?: TimerTask) => {
      if (task && deep?.taskId === task.id) setAsking(task)
      else begin(task)
    },
    [begin, deep?.taskId],
  )
  return (
    <Context.Provider value={startFocus}>
      {children}
      <AlertDialog
        open={!!asking}
        onOpenChange={(open) => !open && setAsking(undefined)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Track this against your first 3 hours?</AlertDialogTitle>
            <AlertDialogDescription>
              “{asking?.title}” is today’s first-3-hours task.{' '}
              {deep &&
                (deep.left
                  ? `You've done ${deep.done} of ${deep.target} pomodoros, with ${deep.left} left on your settings.`
                  : `You've already reached all ${deep.target} pomodoros.`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => begin(asking)}>
              Just this task
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => begin(asking, today)}>
              Track it
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Context.Provider>
  )
}
