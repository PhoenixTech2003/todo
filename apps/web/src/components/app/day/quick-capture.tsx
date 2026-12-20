import { ArrowRight, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { useLocalMutation } from '@/state/hooks'

export function QuickCapture({
  listId,
  onSave,
}: {
  listId?: string
  onSave: () => void
}) {
  const create = useLocalMutation('createTodo')
  return (
    <form
      className="quick-entry bg-card"
      onSubmit={(e) => {
        e.preventDefault()
        const field = e.currentTarget.elements.namedItem(
          'task',
        ) as HTMLInputElement
        const title = field.value.trim()
        if (!title) return
        field.value = ''
        void create({ title, listId, priority: 'none' })
          .then(onSave)
          .catch(() => {
            if (!field.value) field.value = title
            toast.error('Could not add the task.')
          })
      }}
    >
      <Plus size={18} />
      <input
        name="task"
        maxLength={256}
        aria-label="Quick capture"
        placeholder={
          listId ? 'Add a task to this list' : 'What’s on your mind?'
        }
      />
      <button aria-label="Save task">
        <ArrowRight size={18} />
      </button>
    </form>
  )
}
