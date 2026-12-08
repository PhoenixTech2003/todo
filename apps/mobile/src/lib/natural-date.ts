import { en } from 'chrono-node'

export interface NaturalDateMatch {
  date: Date
  /** False for a bare time ("at 9am"), where the day is only assumed. */
  hasDay: boolean
  /** False for a day written without a time: it is due by the end of that day. */
  hasTime: boolean
  index: number
  text: string
}

/**
 * Finds the last date expression in a title and resolves it in local time.
 * The last expression wins because due dates are most often written as a
 * suffix ("Send the report tomorrow at 9"). For ranges, the end is the due
 * moment.
 */
export function parseNaturalDate(
  title: string,
  referenceDate = new Date(),
): NaturalDateMatch | undefined {
  const result = en.casual
    .parse(title, referenceDate, { forwardDate: true })
    .at(-1)

  if (!result) return undefined

  const components = result.end ?? result.start
  const date = components.date()
  const tags = result.tags()
  const hasMeaningfulTime =
    components.isCertain('hour') ||
    tags.has('parser/ENCasualTimeParser') ||
    tags.has('casualReference/tonight')

  // Chrono carries the reference time into date-only relative expressions.
  // A day written without a time has none: it lands on the day's start.
  if (!hasMeaningfulTime) {
    date.setHours(0, 0, 0, 0)
  } else {
    date.setSeconds(0, 0)
  }

  return {
    date,
    hasDay: components.isCertain('day') || components.isCertain('weekday'),
    hasTime: hasMeaningfulTime,
    index: result.index,
    text: result.text,
  }
}

export function naturalDateExpressionKey(match?: NaturalDateMatch) {
  return match?.text.trim().toLocaleLowerCase()
}

export function splitTitleAtNaturalDate(
  title: string,
  match?: NaturalDateMatch,
) {
  if (!match) {
    return { before: title, highlighted: '', after: '' }
  }

  const end = match.index + match.text.length
  return {
    before: title.slice(0, match.index),
    highlighted: title.slice(match.index, end),
    after: title.slice(end),
  }
}
