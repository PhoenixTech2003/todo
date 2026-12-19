import { useQuery } from 'convex/react'
import { Download } from 'lucide-react'
import { api } from '@todo/backend/convex/_generated/api'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const megabytes = (bytes: number) =>
  `${Math.max(1, Math.round(bytes / 1_048_576))} MB`

/**
 * The Android app, straight from the latest EAS build. Hidden until there is
 * one; it then updates itself over the air from inside the app.
 */
export function DownloadApk({
  className,
  size = 'lg',
}: {
  className?: string
  size?: 'sm' | 'lg'
}) {
  const release = useQuery(api.releases.queries.latestAndroid)
  if (!release) return null
  return (
    <Button
      asChild
      variant="outline"
      size={size}
      className={cn(
        size === 'lg' && 'h-12 px-6 text-sm font-semibold',
        className,
      )}
    >
      <a
        aria-label="Download for Android"
        href={release.url}
        download={`todo-${release.version || 'android'}.apk`}
      >
        <Download className="size-4" />
        Download for Android
        <span className="font-mono text-[10px] font-normal text-muted-foreground">
          {release.version && `v${release.version} · `}
          {megabytes(release.size)}
        </span>
      </a>
    </Button>
  )
}
