import { FilterX, ListFilter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export type Priority = 'all' | 'high' | 'medium' | 'low' | 'none'
export type Status = 'all' | 'pending' | 'overdue' | 'completed'

/** Priority and status filters for a page of tasks. */
export function TodoFilters({
  priority = 'all',
  status = 'all',
  onChange,
}: {
  priority?: Priority
  status?: Status
  onChange: (next: { priority?: Priority; status?: Status }) => void
}) {
  const active = priority !== 'all' || status !== 'all'
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="relative h-8 gap-2 rounded-md px-3 text-xs"
          aria-label="Filter tasks"
        >
          <ListFilter className="size-3.5" />
          <span className="hidden sm:inline">Filter</span>
          {active && (
            <span className="absolute -right-1 -top-1 size-2 rounded-full bg-primary" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="grid w-56 gap-2 p-3">
        <Select
          value={priority}
          onValueChange={(v) => onChange({ priority: v as Priority })}
        >
          <SelectTrigger className="h-8 w-full text-xs" aria-label="Priority">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All priorities</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="low">Low</SelectItem>
            <SelectItem value="none">None</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={status}
          onValueChange={(v) => onChange({ status: v as Status })}
        >
          <SelectTrigger className="h-8 w-full text-xs" aria-label="Status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="overdue">Overdue</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
        {active && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs text-destructive hover:bg-destructive/10"
            onClick={() => onChange({ priority: 'all', status: 'all' })}
          >
            <FilterX className="size-3.5" />
            Reset
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}
