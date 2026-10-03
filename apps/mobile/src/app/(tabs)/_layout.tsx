import { Tabs } from 'expo-router'
import { PillTabBar } from '@/components/pill-tab-bar'

export const unstable_settings = { initialRouteName: 'today' }

export default function TabsLayout() {
  return (
    <Tabs
      backBehavior="history"
      tabBar={(props) => <PillTabBar {...props} />}
      screenOptions={{ headerShown: false, animation: 'shift' }}
    >
      <Tabs.Screen name="today" options={{ title: 'Today' }} />
      <Tabs.Screen name="inbox" options={{ title: 'Inbox' }} />
      <Tabs.Screen name="calendar" options={{ title: 'Calendar' }} />
      <Tabs.Screen name="habits" options={{ title: 'Habits' }} />
      <Tabs.Screen
        name="workspaces"
        options={{ title: 'Workspaces', tabBarLabel: 'Spaces' }}
      />
    </Tabs>
  )
}
