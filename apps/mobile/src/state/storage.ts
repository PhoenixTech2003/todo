import { configureSynced } from '@legendapp/state/sync'
import { ObservablePersistMMKV } from '@legendapp/state/persist-plugins/mmkv'

/**
 * Legend's React Native persistence: every persisted observable in the app
 * goes through MMKV, which is synchronous, so state is available on the first
 * render and in the Android widget's headless task.
 */
export const persisted = configureSynced({
  persist: { plugin: ObservablePersistMMKV },
})
