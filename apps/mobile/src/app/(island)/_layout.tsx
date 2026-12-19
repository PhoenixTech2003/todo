import { useValue } from '@legendapp/state/react'
import {
  countCompletedTasks,
  taskProgress,
  perLevel,
  plantStage,
} from '@todo/island/progress'
import { format } from 'date-fns'
import { router, Stack, useSegments } from 'expo-router'
import { Maximize2, Minimize2, X } from 'lucide-react-native'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from 'react-native-safe-area-context'
import IslandWorld from '@/components/island-world'
import { Text } from '@/components/typography'
import { useLocalMutation, useLocalQuery } from '@/state/hooks'
import { useIslandPreferences } from '@/state/preferences'
import { useReplica } from '@/state/provider'

export const unstable_settings = { initialRouteName: 'island' }

function home() {
  router.dismissTo('/island')
}

export default function IslandLayout() {
  const insets = useSafeAreaInsets()
  const [group, route] = useSegments()
  // Keep the scene behind native sheets on the landmark that opened them.
  const [page, setPage] = useState(route ?? 'island')
  const [expanded, setExpanded] = useState(false)
  if (group === '(island)' && route && page !== route) {
    setPage(route)
    if (route === 'island') setExpanded(false)
  }
  const atHome = page === 'island'
  const store = useReplica()
  const settings = useIslandPreferences()
  const completed = useValue(() => countCompletedTasks(store.records$.get()))
  const { level, xp } = taskProgress(completed)
  const date = format(new Date(useValue(store.clock$)), 'yyyy-MM-dd')
  const { todos } = useLocalQuery('getTodosByDate', { date })
  const habits = useLocalQuery('getHabitsWithStatus', { today: date })
  const create = useLocalMutation('createTodo')
  const toggle = useLocalMutation('toggleTodoStatus')
  const Resize = expanded ? Minimize2 : Maximize2

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#221d43',
        paddingTop: insets.top,
        paddingBottom: atHome ? insets.bottom : 0,
      }}
    >
      <View
        style={{
          flex: expanded ? 0 : atHome ? 1 : 0.46,
          height: 0,
          overflow: 'hidden',
        }}
      >
        <IslandWorld
          {...settings}
          page={page}
          expanded={expanded || group !== '(island)'}
          date={date}
          completed={completed}
          quests={todos.map(({ _id, title, status, priority }) => ({
            _id,
            title,
            status,
            priority,
          }))}
          stages={habits.map(plantStage)}
          visit={async (path) => {
            if (path === '/island') home()
            else router.navigate(path === '/dashboard' ? '/workspaces' : path)
          }}
          add={async (title) => {
            await create({ title, dueDate: date, priority: 'none' })
          }}
          toggle={async (todoId, done) => {
            await toggle({ todoId, status: done ? 'completed' : 'pending' })
          }}
          open={async (id) =>
            router.push({ pathname: '/todo/[id]', params: { id } })
          }
          dom={{ style: { flex: 1, backgroundColor: '#292555' } }}
        />
      </View>
      <View
        style={{
          flex: atHome ? 0 : expanded ? 1 : 0.54,
          height: 0,
          overflow: 'hidden',
        }}
        accessibilityElementsHidden={atHome}
        importantForAccessibility={atHome ? 'no-hide-descendants' : 'auto'}
      >
        {!atHome && (
          <View className="flex-row items-center justify-between px-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Return to Ember Isle"
              onPress={home}
              className="size-11 items-center justify-center"
            >
              <X color="white" size={19} />
            </Pressable>
            <Text
              style={{ color: '#ffda82' }}
              className="font-sans-semibold text-sm"
            >
              Level {level} · {xp} / {perLevel} XP
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                expanded ? 'Restore island' : 'Expand journal'
              }
              onPress={() => setExpanded(!expanded)}
              className="size-11 items-center justify-center"
            >
              <Resize size={18} color="white" />
            </Pressable>
          </View>
        )}
        <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
          <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
        </SafeAreaInsetsContext.Provider>
      </View>
    </View>
  )
}
