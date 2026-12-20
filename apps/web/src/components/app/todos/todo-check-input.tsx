import { isAfter, parse } from 'date-fns'
import { CheckIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { PRIORITY_RING } from './task-row'
import type { Todo } from '@/types/global'
import { cn } from '@/lib/utils'
import { useLocalMutation } from '@/state/hooks'

interface TodoCheckInputProps {
  todo: Todo
}

function getTodoStatus({
  status,
  dueDate,
}: {
  status: 'pending' | 'completed' | 'overdue'
  dueDate?: Date
}) {
  if (!dueDate) return status === 'completed' ? 'pending' : 'completed'
  if (status === 'completed') {
    return isAfter(new Date(), dueDate) ? 'overdue' : 'pending'
  }
  return 'completed'
}

export function TodoCheckInput({ todo }: TodoCheckInputProps) {
  const toggle = useLocalMutation('toggleTodoStatus')
  const displayStatus = todo.status
  const isCompleted = displayStatus === 'completed'
  const formattedDate =
    todo.dueDate && todo.dueTime
      ? parse(`${todo.dueDate} ${todo.dueTime}`, 'yyyy-MM-dd HH:mm', new Date())
      : undefined

  const handleClick = () => {
    void toggle({
      todoId: todo._id,
      status: getTodoStatus({ status: displayStatus, dueDate: formattedDate }),
    })
  }

  return (
    <button
      onClick={handleClick}
      className={cn(
        'relative flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px]',
        'transition-[background-color,border-color] duration-[var(--dur-2)] ease-[var(--ease-out)]',
        'active:scale-95 active:duration-[var(--dur-1)]',
        isCompleted
          ? 'border-primary bg-primary'
          : // The ring carries the task's priority.
            PRIORITY_RING[todo.priority],
      )}
      aria-pressed={isCompleted}
      aria-label={`Mark ${todo.title} ${isCompleted ? 'incomplete' : 'complete'}`}
    >
      <AnimatePresence initial={false}>
        {isCompleted && (
          <motion.span
            className="flex"
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.4, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <CheckIcon className="size-2.5 text-primary-foreground stroke-[4px]" />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  )
}
