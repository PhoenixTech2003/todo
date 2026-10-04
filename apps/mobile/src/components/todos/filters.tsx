import { Text } from '@/components/typography'
import { useObservable, useValue } from '@legendapp/state/react'
import { SlidersHorizontal, X } from 'lucide-react-native'
import { Pressable, View } from 'react-native'
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated'
import type { Observable } from '@legendapp/state'
import { Caption, SearchBar, Segmented } from '@/components/ui'
import { useContrastSurface, useTheme } from '@/lib/theme'

export type Priority = 'all' | 'high' | 'medium' | 'low' | 'none'
export type StatusFilter = 'all' | 'pending' | 'overdue' | 'completed'
export type TodoFilters = {
  search: string
  priority: Priority
  status: StatusFilter
  open: boolean
}

export function useTodoFilters() {
  return useObservable<TodoFilters>({
    search: '',
    priority: 'all',
    status: 'all',
    open: false,
  })
}

/** Selector arguments for the current filters. */
export function useFilterArgs(filters$: Observable<TodoFilters>) {
  const searchTerm = useValue(filters$.search).trim() || undefined
  const priority = useValue(filters$.priority)
  const status = useValue(filters$.status)
  return {
    args: { searchTerm, priority: priority === 'all' ? undefined : priority },
    status,
  }
}

export function TodoFilterBar({
  filters$,
  placeholder = 'Search todos',
}: {
  filters$: Observable<TodoFilters>
  placeholder?: string
}) {
  const theme = useTheme()
  const contrastSurface = useContrastSurface()
  const open = useValue(filters$.open)
  const priority = useValue(filters$.priority)
  const status = useValue(filters$.status)
  const search = useValue(filters$.search)
  const active = priority !== 'all' || status !== 'all'
  const count = Number(priority !== 'all') + Number(status !== 'all')
  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <SearchBar value$={filters$.search} placeholder={placeholder} />
        </View>
        <Pressable
          onPress={() => filters$.open.toggle()}
          accessibilityLabel={active ? `Filters, ${count} active` : 'Filters'}
          accessibilityRole="button"
          accessibilityState={{ expanded: open, selected: active }}
          className="size-13 items-center justify-center rounded-2xl border active:opacity-80"
          style={{
            backgroundColor:
              active || open ? theme.primary : contrastSurface.background,
            borderColor:
              active || open ? theme.primary : contrastSurface.border,
          }}
        >
          {active && (
            <View className="absolute -right-1 -top-1 size-5 items-center justify-center rounded-full bg-primary">
              <Text className="text-[10px] font-sans-semibold text-primary-foreground">
                {count}
              </Text>
            </View>
          )}
          <SlidersHorizontal
            size={17}
            color={
              active || open
                ? theme.primaryForeground
                : contrastSurface.foreground
            }
          />
        </Pressable>
      </View>
      {(active || search.trim()) && (
        <View
          className="flex-row flex-wrap items-center gap-2 rounded-2xl border px-3"
          style={{
            backgroundColor: contrastSurface.background,
            borderColor: contrastSurface.border,
          }}
        >
          <Text
            className="flex-1 text-[12px] leading-5"
            style={{ color: contrastSurface.mutedForeground }}
          >
            {[
              search.trim() ? `“${search.trim()}”` : '',
              priority !== 'all'
                ? `${priority === 'none' ? 'No' : priority} priority`
                : '',
              status !== 'all' ? status : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search and filters"
            onPress={() => {
              filters$.search.set('')
              filters$.priority.set('all')
              filters$.status.set('all')
            }}
            className="min-h-11 flex-row items-center gap-1.5 rounded-xl px-3 active:opacity-60"
          >
            <X size={14} color={contrastSurface.mutedForeground} />
            <Text
              className="text-[12px] font-sans-semibold"
              style={{ color: contrastSurface.foreground }}
            >
              Clear
            </Text>
          </Pressable>
        </View>
      )}
      {open && (
        <Animated.View
          entering={FadeInUp.duration(180)}
          exiting={FadeOutUp.duration(120)}
          className="gap-3 rounded-2xl border p-4"
          style={{
            backgroundColor: contrastSurface.background,
            borderColor: contrastSurface.border,
          }}
        >
          <Caption
            className="uppercase tracking-widest"
            style={{ color: contrastSurface.mutedForeground }}
          >
            Priority
          </Caption>
          <Segmented
            value$={filters$.priority}
            options={[
              { value: 'all', label: 'All' },
              { value: 'high', label: 'High', color: theme.destructive },
              { value: 'medium', label: 'Medium', color: theme.medium },
              { value: 'low', label: 'Low', color: theme.low },
              { value: 'none', label: 'None' },
            ]}
          />
          <Caption
            className="uppercase tracking-widest"
            style={{ color: contrastSurface.mutedForeground }}
          >
            Status
          </Caption>
          <Segmented
            value$={filters$.status}
            options={[
              { value: 'all', label: 'All' },
              { value: 'pending', label: 'Pending' },
              { value: 'overdue', label: 'Overdue' },
              { value: 'completed', label: 'Completed' },
            ]}
          />
        </Animated.View>
      )}
    </View>
  )
}
