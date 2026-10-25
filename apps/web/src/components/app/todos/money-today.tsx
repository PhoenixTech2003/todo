import { format } from 'date-fns'
import { Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Docket, DocketHeader, DocketRow } from '@/components/app/docket'
import { Button } from '@/components/ui/button'
import { useMoneyCalendar } from '@/hooks/use-money-calendar'

/**
 * From Money, when connected: bills due today, and a nudge to log the day's
 * spending once Money's reminder time has passed and nothing is logged yet.
 */
export function MoneyToday({ today }: { today: string }) {
  const money = useMoneyCalendar(today, today)
  const log = money.log
  const late = log && log.date === today && !log.loggedToday && format(new Date(), 'HH:mm') >= log.reminderTime
  if (!money.items.length && !late) return null
  return (
    <Docket>
      <DocketHeader label="From Money" />
      {late && (
        <DocketRow>
          <Wallet className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
            <p className="text-sm">
              Log today’s spending
              {log.streak > 1 && <span className="text-muted-foreground"> to keep your {log.streak}-day streak</span>}
            </p>
            {money.appUrl && (
              <Button variant="outline" size="sm" asChild>
                <a href={money.appUrl} target="_blank" rel="noreferrer">
                  Open Money
                </a>
              </Button>
            )}
          </div>
        </DocketRow>
      )}
      {money.items.map((item) => (
        <DocketRow key={`${item.kind}:${item.id}`}>
          <Wallet className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
            <p className="truncate text-sm">
              {item.title} <span className="font-mono text-[11px] text-muted-foreground">{item.amount}</span>
            </p>
            {item.kind === 'bill' && !item.autoPost && (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  toast.promise(money.markPaid(item), {
                    loading: 'Marking paid in Money…',
                    success: `"${item.title}" marked paid in Money`,
                    error: 'Money could not mark this bill paid.',
                  })
                }
              >
                Mark paid
              </Button>
            )}
          </div>
        </DocketRow>
      ))}
    </Docket>
  )
}
