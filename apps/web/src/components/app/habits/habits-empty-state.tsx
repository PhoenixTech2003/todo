import { Sprout } from 'lucide-react'
import { CreateHabitDialog } from './create-habit-dialog'

export function HabitsEmptyState() {
  return (
    <section className="journal-panel mt-5 flex flex-col items-center gap-3 text-center">
      <Sprout className="mt-6 size-9 text-chart-3" />
      <h2 className="text-xl font-bold tracking-tight">
        What would you like to change?
      </h2>
      <p className="mb-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        Build a routine with daily or weekly check-ins, or track clean days for
        a habit you want to break.
      </p>
      <div className="mb-6">
        <CreateHabitDialog />
      </div>
    </section>
  )
}
