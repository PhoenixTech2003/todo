import { Skeleton } from '@/components/ui/skeleton'

export function HabitsPageSkeleton() {
  return (
    <div className="journal space-y-5" aria-label="Loading habits">
      <Skeleton className="h-40 rounded-2xl" />
      <div className="flex justify-between">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-10 w-24" />
      </div>
      <div className="journal-panel space-y-5">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14" />
        ))}
      </div>
    </div>
  )
}
