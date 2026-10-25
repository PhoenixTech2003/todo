import { useAction, useQuery } from 'convex/react'
import { useEffect, useRef } from 'react'
import { api } from '@todo/backend/convex/_generated/api'
import type { FunctionReturnType } from 'convex/server'

export type MoneyItem = NonNullable<
  FunctionReturnType<typeof api.money.queries.moneyCalendar>
>['items'][number]

/** Money's bills and loan repayments, live. Empty when Money isn't connected. */
export function useMoneyCalendar() {
  const connection = useQuery(api.money.queries.connection)
  const snapshot = useQuery(api.money.queries.moneyCalendar, connection ? {} : 'skip')
  const fill = useAction(api.money.actions.syncMoneyCalendar)
  const markPaid = useAction(api.money.actions.markBillPaid)
  const filled = useRef(false)
  useEffect(() => {
    if (!connection || snapshot !== null || filled.current) return
    filled.current = true
    fill().catch(() => undefined)
  }, [connection, snapshot, fill])
  return {
    items: snapshot?.items ?? [],
    markPaid: (item: MoneyItem) => markPaid({ billId: item.id, dueDate: item.dueDate }),
  }
}
