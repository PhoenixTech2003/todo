import { useValue } from '@legendapp/state/react'
import { useCallback } from 'react'
import { selectors } from './selectors'
import { useReplica } from './provider'
import type { ActionArgs } from './actions'
import type { Replica } from './model'

/** The current time from the replica's clock, so pages roll over at midnight. */
export function useNow() {
  return new Date(useValue(useReplica().clock$))
}

type Query = keyof typeof selectors
type Args<T extends Query> = Parameters<(typeof selectors)[T]>[1]
type Result<T extends Query> = ReturnType<(typeof selectors)[T]>
export function useLocalQuery<T extends Query>(
  name: T,
  args: Args<T>,
): Result<T>
export function useLocalQuery<T extends Query>(
  name: T,
  args: Args<T> | 'skip',
): Result<T> | undefined
export function useLocalQuery<T extends Query>(
  name: T,
  args: Args<T> | 'skip',
): Result<T> | undefined {
  const store = useReplica()
  return useValue(() => {
    store.clock$.get()
    return args === 'skip'
      ? undefined
      : (selectors[name] as (r: Replica, a: Args<T>) => Result<T>)(
          store.records$.get(),
          args,
        )
  })
}
export function useLocalMutation<T extends keyof ActionArgs>(name: T) {
  const store = useReplica()
  return useCallback(
    (args: ActionArgs[T]) => store.act(name, args),
    [store, name],
  )
}
