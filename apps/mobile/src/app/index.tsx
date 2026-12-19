import { Redirect, router } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useLocalUserId } from '@/state/session'
import IslandWorld from '@/components/island-world'
import { useIslandPreferences } from '@/state/preferences'

export default function Index() {
  const settings = useIslandPreferences()
  if (useLocalUserId()) return <Redirect href="/island" />
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#292555' }}>
      <IslandWorld
        {...settings}
        signIn={async () => router.push('/sign-in')}
        dom={{ style: { flex: 1, backgroundColor: '#292555' } }}
      />
    </SafeAreaView>
  )
}
