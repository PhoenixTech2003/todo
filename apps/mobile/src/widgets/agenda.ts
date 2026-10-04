import { format } from 'date-fns'
import { selectors } from '@/state/selectors'
import { dailyOverview, overviewColors } from '@/lib/daily-overview'
import type { Replica } from '@/state/model'

export type TodayWidgetProps = ReturnType<typeof dailyOverview> & {
  signedIn: boolean
  dateLabel: string
  planURL: string
  colors: typeof overviewColors
}

export function agendaProps(
  records: Replica,
  now = new Date(),
): TodayWidgetProps {
  const date = format(now, 'yyyy-MM-dd')
  const { todos } = selectors.getTodosByDate(records, { date })
  return {
    ...dailyOverview(todos),
    signedIn: true,
    dateLabel: format(now, 'EEE, d MMM'),
    planURL: `todo:///todo/edit?date=${date}`,
    colors: overviewColors,
  }
}

export const signedOutProps: TodayWidgetProps = {
  ...dailyOverview([]),
  signedIn: false,
  dateLabel: '',
  planURL: 'todo:///sign-in',
  colors: overviewColors,
}
