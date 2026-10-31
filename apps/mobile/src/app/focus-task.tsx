import { Text } from '@/components/typography'
import { useMutation } from 'convex/react'
import { router } from 'expo-router'
import { useMemo } from 'react'
import { Pressable, View } from 'react-native'
import { api } from '@todo/backend/convex/_generated/api'
import { useFocus } from '@/components/focus/use-focus'
import { SheetBody, SheetTitle } from '@/components/ui'
import { focusTask$ } from '@/state/focus'
import { useLocalQuery } from '@/state/hooks'
import type { TimerTask } from '@todo/backend/convex/pomodoro/timer'

/** What the time counts towards; open tasks only. */
export default function FocusTask() {
  const { timer, today } = useFocus()
  const assign = useMutation(api.pomodoro.mutations.assign)
  const overdue = useLocalQuery('GetAllOverdueTodos', {})
  const upcoming = useLocalQuery('GetAllUpcomingTodos', { today })
  const inbox = useLocalQuery('GetInboxPendingTodos', {})
  const todos = useMemo(
    () => [
      ...new Map(
        [...overdue, ...upcoming, ...inbox].map((t) => [t._id as string, t]),
      ).values(),
    ],
    [overdue, upcoming, inbox],
  )
  const pick = (task?: TimerTask) => {
    if (!timer || timer.status === 'idle') focusTask$.set(task)
    // A running block goes wholly to the task it ends on.
    else void assign({ task })
    router.back()
  }
  return (
    <SheetBody>
      <SheetTitle eyebrow="Focus" title="What are you working on?" />
      <View>
        <Row title="No task" onPress={() => pick()} />
        {todos.map((todo) => (
          <Row
            key={todo._id}
            title={todo.title}
            onPress={() => pick({ id: todo._id, title: todo.title })}
          />
        ))}
      </View>
    </SheetBody>
  )
}

function Row({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="min-h-12 justify-center border-b border-hairline py-3 active:bg-muted"
    >
      <Text numberOfLines={2} className="text-[15px] text-foreground">
        {title}
      </Text>
    </Pressable>
  )
}
