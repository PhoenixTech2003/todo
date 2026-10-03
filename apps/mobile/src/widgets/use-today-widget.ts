import { useEffect } from 'react'
import { AppState } from 'react-native'
import { observe } from '@legendapp/state'
import { agendaProps } from './agenda'
import { publishTodayWidget } from './today'
import { useReplica } from '@/state/provider'

/** Keep the overview in step with task edits, day changes, and app resumes. */
export function useTodayWidget() {
  const store = useReplica()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const sync = async () => {
      try {
        await publishTodayWidget(agendaProps(store.records$.peek()))
      } catch (error) {
        console.warn('Widget update failed', error)
      }
    }
    const dispose = observe(() => {
      store.records$.get()
      store.clock$.get()
      clearTimeout(timer)
      timer = setTimeout(sync, 400)
    })
    const foreground = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync()
    })
    return () => {
      clearTimeout(timer)
      dispose()
      foreground.remove()
    }
  }, [store])
}
