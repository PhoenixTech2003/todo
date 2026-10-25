import { useAction, useQuery } from 'convex/react'
import { useEffect, useRef } from 'react'
import { api } from '@todo/backend/convex/_generated/api'
import type { FunctionReturnType } from 'convex/server'

export type MoneyItem = NonNullable<
  FunctionReturnType<typeof api.money.queries.moneyCalendar>
>['items'][number]

/**
 * Money's bills and loan repayments due from one day to another, live: Money
 * sends a fresh snapshot after every change. Empty when Money isn't connected.
 */
export function useMoneyCalendar(from: string, to: string) {
  const connection = useQuery(api.money.queries.connection)
  const snapshot = useQuery(api.money.queries.moneyCalendar, connection ? {} : 'skip')
  const fill = useAction(api.money.actions.syncMoneyCalendar)
  const markPaid = useAction(api.money.actions.markBillPaid)
  const filled = useRef(false)

  // The first snapshot after connecting, in case Money's push hasn't arrived.
  useEffect(() => {
    if (!connection || snapshot !== null || filled.current) return
    filled.current = true
    fill().catch(() => undefined)
  }, [connection, snapshot, fill])

  const items = (snapshot?.items ?? []).filter((item) => item.dueDate >= from && item.dueDate <= to)
  return {
    items,
    log: snapshot?.log ?? null,
    appUrl: snapshot?.appUrl ?? null,
    markPaid: (item: MoneyItem) => markPaid({ billId: item.id, dueDate: item.dueDate }),
  }
}
