import type { Card } from '@todo/backend/convex/wrapped/cards'
import { cn } from '@/lib/utils'

/** Shades of the card's own ink, strongest first, for parts of a whole. */
const SHADES = [1, 0.62, 0.38, 0.22, 0.13, 0.08]
const LEVELS = [0.12, 0.34, 0.56, 0.78, 1]
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

const title = 'text-[clamp(30px,5.2vh,46px)] leading-[0.95] font-black tracking-[-0.04em] text-balance'
const line = 'max-w-[32ch] text-[17px] leading-snug opacity-80 text-pretty'

/** One page of the story, drawn in its tone's ink. */
export function StoryCard({ card }: { card: Card }) {
  switch (card.kind) {
    case 'intro':
      return (
        <Body>
          <h2 className="text-[min(11cqh,15.5cqw)] leading-[0.84] font-black tracking-[-0.055em] text-balance">
            {card.title}
          </h2>
          <p className={line}>{card.line}</p>
        </Body>
      )
    case 'stat':
      return (
        <Body>
          {/* The numeral is the card: as large as the page allows, by its length. */}
          <p
            className="-ml-[0.06em] leading-[0.8] font-black tracking-[-0.07em] whitespace-nowrap tabular-nums"
            style={{
              fontSize: `min(26cqh, ${(84 / Math.max(1.6, card.value.length * 0.6)).toFixed(1)}cqw)`,
            }}
          >
            {card.value}
          </p>
          <p className="text-[clamp(22px,3.4vh,30px)] leading-tight font-bold tracking-[-0.02em]">
            {card.label}
          </p>
          {card.line && <p className={line}>{card.line}</p>}
        </Body>
      )
    case 'bars': {
      const max = Math.max(1, ...card.bars.map((b) => b.value))
      return (
        <Body>
          <h2 className={title}>{card.title}</h2>
          <div className="flex h-[34vh] max-h-72 items-end gap-[3px]" aria-hidden>
            {card.bars.map((bar, i) => (
              <div key={i} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-2">
                <div
                  className="w-full rounded-t-[4px] bg-current"
                  style={{
                    height: `${Math.max(2, (bar.value / max) * 100)}%`,
                    opacity: i === card.peak ? 1 : 0.3,
                  }}
                />
                <span className="h-4 text-center text-[11px] leading-4 font-semibold whitespace-nowrap opacity-75">
                  {bar.label}
                </span>
              </div>
            ))}
          </div>
          {card.line && <p className={line}>{card.line}</p>}
        </Body>
      )
    }
    case 'split': {
      const total = card.parts.reduce((sum, p) => sum + p.value, 0) || 1
      return (
        <Body>
          <h2 className={title}>{card.title}</h2>
          <div className="flex h-14 overflow-hidden rounded-full" aria-hidden>
            {card.parts.map((part, i) => (
              <div
                key={part.label}
                className="h-full bg-current"
                style={{ width: `${(part.value / total) * 100}%`, opacity: SHADES[i] }}
              />
            ))}
          </div>
          <ul className="flex flex-col gap-2">
            {card.parts.map((part, i) => (
              <li key={part.label} className="flex items-center gap-3 text-[17px]">
                <span className="size-3 rounded-full bg-current" style={{ opacity: SHADES[i] }} />
                <span className="flex-1 font-medium">{part.label}</span>
                <span className="font-bold tabular-nums">{part.value}</span>
                <span className="w-12 text-right tabular-nums opacity-70">
                  {Math.round((part.value / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
          {card.line && <p className={line}>{card.line}</p>}
        </Body>
      )
    }
    case 'rank':
      return (
        <Body>
          <h2 className={title}>{card.title}</h2>
          <ol className="flex flex-col gap-4">
            {card.rows.map((row, i) => (
              <li key={i} className="flex flex-col gap-1.5">
                <span className="truncate text-xl leading-tight font-bold tracking-[-0.01em]">
                  {row.title}
                </span>
                <span className="text-[15px] opacity-75">{row.detail}</span>
                {row.ratio !== undefined && (
                  <span className="h-1.5 overflow-hidden rounded-full bg-current/20">
                    <span
                      className="block h-full rounded-full bg-current"
                      style={{ width: `${Math.max(4, row.ratio * 100)}%` }}
                    />
                  </span>
                )}
              </li>
            ))}
          </ol>
          {card.line && <p className={line}>{card.line}</p>}
        </Body>
      )
    case 'heatmap':
      return (
        <Body>
          <h2 className={title}>{card.title}</h2>
          <div className="grid grid-cols-7 gap-1.5" role="img" aria-label={card.title}>
            {WEEK.map((day, i) => (
              <span key={i} className="text-center text-[11px] font-semibold opacity-70">
                {day}
              </span>
            ))}
            {Array.from({ length: card.offset }, (_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {card.days.map((day) => (
              <span
                key={day.date}
                title={`${day.date}: ${day.count}`}
                className={cn(
                  'aspect-square rounded-[6px] bg-current',
                  card.days.length <= 7 && 'rounded-[10px]',
                )}
                style={{ opacity: LEVELS[day.level] }}
              />
            ))}
          </div>
          {card.line && <p className={line}>{card.line}</p>}
        </Body>
      )
    case 'persona':
      return (
        <Body>
          <span className="text-[clamp(88px,17vh,148px)] leading-none" aria-hidden>
            {card.badge}
          </span>
          <h2 className="text-[min(9cqh,14cqw)] leading-[0.86] font-black tracking-[-0.05em] text-balance">
            {card.title}
          </h2>
          <p className={line}>{card.line}</p>
        </Body>
      )
    case 'summary':
      return (
        <Body>
          <h2 className={title}>{card.title}</h2>
          <dl className="flex flex-col">
            {card.rows.map((row) => (
              <div
                key={row.label}
                className="flex items-baseline justify-between gap-4 border-t border-current/20 py-3 text-lg"
              >
                <dt className="opacity-75">{row.label}</dt>
                <dd className="text-right text-xl font-bold tracking-[-0.01em]">{row.value}</dd>
              </div>
            ))}
          </dl>
        </Body>
      )
  }
}

function Body({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col justify-end gap-5">{children}</div>
}
