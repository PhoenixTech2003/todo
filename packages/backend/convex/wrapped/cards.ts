import { format, parseISO } from 'date-fns'
import { hoursAndMinutes } from '../pomodoro/timer'
import type { HabitCategory, Period, WrapStats } from './validators'

/**
 * ── The story ──
 *
 * A wrap is told as a run of full-bleed cards, one idea each. Both apps draw
 * the same cards from here, so the wording and order never drift apart; only
 * the drawing is theirs. Cards with nothing to say are left out.
 */

export type Tone = 'ember' | 'ink' | 'moss' | 'tide' | 'plum' | 'gold'

/** Story colours are the same in light and dark: each card is its own page. */
export const TONES: Record<Tone, { background: string; foreground: string }> = {
  ember: { background: '#E8553A', foreground: '#1C0D08' },
  ink: { background: '#1A1A1A', foreground: '#F5F3EE' },
  moss: { background: '#2F7D57', foreground: '#F1FAF5' },
  tide: { background: '#2E5FA8', foreground: '#F1F5FC' },
  plum: { background: '#6B4A9B', foreground: '#F7F2FD' },
  gold: { background: '#E5B53F', foreground: '#1F1706' },
}

type Base = { id: string; tone: Tone; kicker: string }
export type Bar = { label: string; value: number }
export type Part = { label: string; value: number }
export type Row = { title: string; detail: string; ratio?: number }
export type HeatDay = { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 }

export type Card = Base &
  (
    | { kind: 'intro'; title: string; line: string }
    | { kind: 'stat'; value: string; label: string; line?: string }
    | {
        kind: 'bars'
        title: string
        line?: string
        bars: Array<Bar>
        peak: number
      }
    | { kind: 'split'; title: string; line?: string; parts: Array<Part> }
    | { kind: 'rank'; title: string; line?: string; rows: Array<Row> }
    | {
        kind: 'heatmap'
        title: string
        line?: string
        days: Array<HeatDay>
        /** Blank cells before the first day, Monday first. */
        offset: number
      }
    | { kind: 'persona'; badge: string; title: string; line: string }
    | {
        kind: 'summary'
        title: string
        rows: Array<{ label: string; value: string }>
      }
  )

export type WrapLike = {
  period: Period
  start: string
  end: string
  stats: WrapStats
}

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]
const CATEGORY: Record<HabitCategory, string> = {
  health: 'health',
  fitness: 'fitness',
  learning: 'learning',
  mindfulness: 'mindfulness',
  productivity: 'productivity',
  social: 'social',
  creative: 'creative',
  other: 'other things',
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en')} ${n === 1 ? one : many}`
const pct = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 100) : 0
const peakOf = (values: Array<number>) =>
  values.reduce((best, n, i) => (n > values[best] ? i : best), 0)

export function hourLabel(hour: number) {
  if (hour === 0) return 'midnight'
  if (hour === 12) return 'noon'
  return hour < 12 ? `${hour} am` : `${hour - 12} pm`
}

export function duration(minutes: number) {
  if (minutes < 1) return 'under a minute'
  if (minutes < 60) return plural(Math.round(minutes), 'minute')
  if (minutes < 48 * 60) return plural(Math.round(minutes / 60), 'hour')
  return plural(Math.round(minutes / 1440), 'day')
}

/** "13–19 Oct 2026", "28 Sep – 4 Oct 2026", "October 2026" or "2026". */
export function rangeLabel({
  period,
  start,
  end,
}: Pick<WrapLike, 'period' | 'start' | 'end'>) {
  const from = parseISO(start)
  const to = parseISO(end)
  if (period === 'year') return format(from, 'yyyy')
  if (period === 'month') return format(from, 'MMMM yyyy')
  return from.getMonth() === to.getMonth()
    ? `${format(from, 'd')}–${format(to, 'd MMM yyyy')}`
    : `${format(from, 'd MMM')} – ${format(to, 'd MMM yyyy')}`
}

/** What the period is called in a sentence: "week", the month's name, or the year. */
export const nounOf = ({
  period,
  start,
}: Pick<WrapLike, 'period' | 'start'>) =>
  period === 'week'
    ? 'week'
    : format(parseISO(start), period === 'month' ? 'MMMM' : 'yyyy')

/** "this week", "in October", "in 2026". */
const duringOf = (wrap: Pick<WrapLike, 'period' | 'start'>) =>
  wrap.period === 'week' ? 'this week' : `in ${nounOf(wrap)}`

function versus(now: number, before: number, period: Period) {
  const last = `last ${period}`
  if (now === before) return `the same as ${last}`
  return now > before
    ? `${(now - before).toLocaleString('en')} more than ${last}`
    : `${(before - now).toLocaleString('en')} fewer than ${last}`
}

/** One line for the push and the list: the period's biggest numbers. */
export function teaser({ tasks, habits, breaking, focus }: WrapStats) {
  const parts = []
  if (tasks.completed) parts.push(`finished ${plural(tasks.completed, 'task')}`)
  if (habits.checkIns)
    parts.push(`checked in ${plural(habits.checkIns, 'time')}`)
  if (habits.bestStreak && habits.bestStreak.count > 2)
    parts.push(`kept a ${habits.bestStreak.count}-day streak`)
  if (breaking?.cleanDays)
    parts.push(`stayed clean for ${plural(breaking.cleanDays, 'day')}`)
  if (focus && focus.minutes >= 30)
    parts.push(`focused for ${hoursAndMinutes(focus.minutes)}`)
  if (!parts.length) return 'Tap to see how it went.'
  const last = parts.pop()
  return `You ${parts.length ? `${parts.join(', ')} and ${last}` : last}. Tap to unwrap it.`
}

export function persona({ tasks, habits, plans, focus }: WrapStats) {
  const peak = tasks.completed >= 3 ? peakOf(tasks.byHour) : undefined
  const kept = habits.perHabit.reduce((sum, h) => sum + h.done, 0)
  const possible = habits.perHabit.reduce((sum, h) => sum + h.possible, 0)
  if (focus && focus.pomos >= 10 && focus.pomos / (focus.pomos + focus.stopped) >= 0.8)
    return {
      badge: '🍅',
      title: 'The Deep Worker',
      line: 'You sat down, started the timer and stayed until it rang.',
    }
  if (plans.planned >= 3 && plans.doneOnDay / plans.planned >= 0.7)
    return {
      badge: '🗺️',
      title: 'The Planner',
      line: 'You made a plan and then you followed it.',
    }
  if (habits.checkIns >= 5 && possible && kept / possible >= 0.8)
    return {
      badge: '🔁',
      title: 'Creature of Habit',
      line: 'You turned up for your habits almost every time.',
    }
  if (tasks.completed >= 3 && tasks.priority.high / tasks.completed >= 0.5)
    return {
      badge: '🔥',
      title: 'The Firefighter',
      line: 'You went straight for what mattered most.',
    }
  if (peak !== undefined && peak >= 4 && peak < 9)
    return {
      badge: '🌅',
      title: 'The Early Bird',
      line: 'You got things done before most people had their coffee.',
    }
  if (peak !== undefined && (peak >= 21 || peak < 4))
    return {
      badge: '🦉',
      title: 'The Night Owl',
      line: 'You did your best work after dark.',
    }
  if (tasks.due >= 3 && tasks.dueDone / tasks.due >= 0.8)
    return { badge: '✅', title: 'The Closer', line: 'What was due got done.' }
  if (tasks.created >= 5 && tasks.created >= tasks.completed * 2)
    return {
      badge: '💡',
      title: 'The Idea Machine',
      line: 'Ideas came faster than anyone could finish them.',
    }
  return {
    badge: '🧭',
    title: 'The Steady Hand',
    line: 'A little of everything, kept moving.',
  }
}

export function storyCards(wrap: WrapLike, live = false): Array<Card> {
  const { tasks, habits, breaking, plans, notes, focus, stoic } = wrap.stats
  const { period } = wrap
  const noun = nounOf(wrap)
  const during = duringOf(wrap)
  const range = rangeLabel(wrap)
  const cards: Array<Card> = []
  const add = (card: Card) => cards.push(card)

  add({
    id: 'intro',
    kind: 'intro',
    tone: 'ember',
    kicker: range,
    title: live ? `Your ${noun} so far` : `Your ${noun}, wrapped`,
    line: live
      ? 'The story until now. The full wrap arrives when it ends.'
      : 'Here is how it went. Tap or swipe to go through it.',
  })

  // ── Tasks ──
  if (tasks.completed || tasks.created)
    add({
      id: 'completed',
      kind: 'stat',
      tone: 'ink',
      kicker: 'Tasks',
      value: tasks.completed.toLocaleString('en'),
      label: tasks.completed === 1 ? 'task completed' : 'tasks completed',
      line: `That is ${versus(tasks.completed, tasks.completedPrev, period)}. You added ${plural(tasks.created, 'new one')}.`,
    })
  if (tasks.due)
    add({
      id: 'due',
      kind: 'stat',
      tone: 'moss',
      kicker: 'Follow-through',
      value: `${pct(tasks.dueDone, tasks.due)}%`,
      label: 'of what was due got done',
      line: `${tasks.dueDone} of ${plural(tasks.due, 'task')} due ${during}.`,
    })
  if (tasks.completed) {
    const { high, medium, low, none } = tasks.priority
    add({
      id: 'priority',
      kind: 'split',
      tone: 'ember',
      kicker: 'Priorities',
      title: `${pct(high, tasks.completed)}% of what you finished was high priority`,
      line: tasks.highCreated
        ? `You flagged ${plural(tasks.highCreated, 'task')} as high priority and closed ${tasks.highDone}.`
        : undefined,
      parts: [
        { label: 'High', value: high },
        { label: 'Medium', value: medium },
        { label: 'Low', value: low },
        { label: 'None', value: none },
      ].filter((p) => p.value),
    })
  }
  if (tasks.completed >= 2) {
    const peak = peakOf(tasks.byWeekday)
    add({
      id: 'weekday',
      kind: 'bars',
      tone: 'tide',
      kicker: 'Rhythm',
      title: `${WEEKDAYS[peak]} was your power day`,
      line: `${plural(tasks.byWeekday[peak], 'task')} done on ${period === 'week' ? 'that day' : `${WEEKDAYS[peak]}s`}.`,
      bars: tasks.byWeekday.map((value, i) => ({
        label: WEEKDAYS[i][0],
        value,
      })),
      peak,
    })
  }
  if (tasks.completed >= 3) {
    const peak = peakOf(tasks.byHour)
    add({
      id: 'hour',
      kind: 'bars',
      tone: 'plum',
      kicker: 'Peak hour',
      title: `You get the most done around ${hourLabel(peak)}`,
      line: tasks.dueTime
        ? `Your favourite due time is ${tasks.dueTime}.`
        : undefined,
      bars: tasks.byHour.map((value, i) => ({
        label: i % 6 === 0 ? hourLabel(i) : '',
        value,
      })),
      peak,
    })
  }
  if (tasks.typicalMinutes !== undefined && tasks.fastest && tasks.slowest)
    add({
      id: 'speed',
      kind: 'rank',
      tone: 'gold',
      kicker: 'Speed',
      title: `A typical task took ${duration(tasks.typicalMinutes)} from idea to done`,
      rows: [
        {
          title: tasks.fastest.title,
          detail: `Fastest: ${duration(tasks.fastest.minutes)}`,
        },
        ...(tasks.completed > 1
          ? [
              {
                title: tasks.slowest.title,
                detail: `Slowest: ${duration(tasks.slowest.minutes)}`,
              },
            ]
          : []),
      ],
    })
  if (tasks.onTime + tasks.late)
    add({
      id: 'on-time',
      kind: 'split',
      tone: 'moss',
      kicker: 'Deadlines',
      title: `${pct(tasks.onTime, tasks.onTime + tasks.late)}% finished on time`,
      line: tasks.late
        ? `${plural(tasks.late, 'task')} came in after the due date.`
        : 'Not one came in late.',
      parts: [
        { label: 'On time', value: tasks.onTime },
        { label: 'Late', value: tasks.late },
      ].filter((p) => p.value),
    })
  if (tasks.overdue || tasks.mostMoved)
    add({
      id: 'overdue',
      kind: 'stat',
      tone: 'ember',
      kicker: 'Slipped',
      value: tasks.overdue.toLocaleString('en'),
      label: tasks.overdue === 1 ? 'task went overdue' : 'tasks went overdue',
      line: tasks.mostMoved
        ? `“${tasks.mostMoved.title}” was pushed back ${plural(tasks.mostMoved.count, 'time')}.`
        : undefined,
    })
  if (tasks.lists.length) {
    const inbox =
      tasks.inbox + tasks.filed
        ? ` ${tasks.inbox} of your new tasks stayed in the Inbox and ${tasks.filed} were filed.`
        : ''
    add({
      id: 'lists',
      kind: 'rank',
      tone: 'tide',
      kicker: 'Where the work was',
      title: `Most got done in ${tasks.lists[0].title}`,
      line:
        `${tasks.workspace ? `${tasks.workspace.title} was your busiest workspace.` : ''}${inbox}`.trim() ||
        undefined,
      rows: tasks.lists.map((list) => ({
        title: list.title,
        detail: `${list.count} done${list.place ? ` in ${list.place}` : ''}`,
        ratio: list.count / tasks.lists[0].count,
      })),
    })
  }
  if (tasks.subtasksDone || tasks.mostBrokenDown)
    add({
      id: 'subtasks',
      kind: 'stat',
      tone: 'plum',
      kicker: 'Step by step',
      value: tasks.subtasksDone.toLocaleString('en'),
      label:
        tasks.subtasksDone === 1 ? 'subtask ticked off' : 'subtasks ticked off',
      line: tasks.mostBrokenDown
        ? `“${tasks.mostBrokenDown.title}” was split into ${plural(tasks.mostBrokenDown.count, 'step')}.`
        : undefined,
    })
  if (tasks.series.length)
    add({
      id: 'series',
      kind: 'rank',
      tone: 'moss',
      kicker: 'Routines',
      title: 'How your repeating tasks went',
      rows: tasks.series.map((s) => ({
        title: s.title,
        detail: `${s.done} of ${s.due} done`,
        ratio: s.done / s.due,
      })),
    })
  if (tasks.deleted)
    add({
      id: 'deleted',
      kind: 'stat',
      tone: 'ink',
      kicker: 'Clean-up',
      value: tasks.deleted.toLocaleString('en'),
      label: tasks.deleted === 1 ? 'task cleared out' : 'tasks cleared out',
      line: 'Sometimes done means deleted.',
    })
  if (tasks.oldestOpen && tasks.oldestOpen.days >= 7)
    add({
      id: 'oldest',
      kind: 'stat',
      tone: 'gold',
      kicker: 'Still waiting',
      value: tasks.oldestOpen.days.toLocaleString('en'),
      label: 'days and counting',
      line: `“${tasks.oldestOpen.title}” is your oldest open task.`,
    })

  // ── Habits ──
  if (habits.checkIns) {
    add({
      id: 'check-ins',
      kind: 'stat',
      tone: 'moss',
      kicker: 'Habits',
      value: habits.checkIns.toLocaleString('en'),
      label: habits.checkIns === 1 ? 'habit check-in' : 'habit check-ins',
      line: `Across ${plural(habits.active, 'habit')}, ${versus(habits.checkIns, habits.checkInsPrev, period)}.`,
    })
    const checkedDays = habits.days.filter((d) => d.count).length
    if (period === 'year') {
      // A year of days is too tall to read; its months tell the same story.
      const months = Array<number>(12).fill(0)
      for (const d of habits.days)
        months[parseISO(d.date).getMonth()] += d.count
      const peak = peakOf(months)
      add({
        id: 'heatmap',
        kind: 'bars',
        tone: 'ink',
        kicker: 'Every month',
        title: `${format(new Date(2000, peak, 1), 'MMMM')} was your best habit month`,
        line: `You checked in on ${plural(checkedDays, 'day')} of ${habits.days.length}.`,
        bars: months.map((value, i) => ({
          label: format(new Date(2000, i, 1), 'MMMMM'),
          value,
        })),
        peak,
      })
    } else {
      const max = Math.max(...habits.days.map((d) => d.count))
      add({
        id: 'heatmap',
        kind: 'heatmap',
        tone: 'ink',
        kicker: 'Every day',
        title: `You checked in on ${plural(checkedDays, 'day')} of ${habits.days.length}`,
        days: habits.days.map((d) => ({
          ...d,
          level: (d.count
            ? Math.max(1, Math.ceil((d.count / max) * 4))
            : 0) as HeatDay['level'],
        })),
        offset: (parseISO(wrap.start).getDay() + 6) % 7,
      })
    }
  }
  if (habits.perHabit.length && habits.checkIns) {
    const best = habits.perHabit[0]
    add({
      id: 'consistency',
      kind: 'rank',
      tone: 'tide',
      kicker: 'Consistency',
      title:
        best.done === best.possible
          ? `${best.title}: not one missed`
          : `${best.title} was your most consistent`,
      rows: habits.perHabit.slice(0, 5).map((h) => ({
        title: h.title,
        detail: `${h.done} of ${h.possible}${h.focus ? ', a focus habit' : ''}`,
        ratio: h.done / h.possible,
      })),
    })
  }
  if (habits.categories.length > 1) {
    const lead = habits.categories[0]
    add({
      id: 'categories',
      kind: 'split',
      tone: 'plum',
      kicker: 'Where your habits went',
      title: `${pct(lead.count, habits.checkIns)}% went to ${CATEGORY[lead.category]}`,
      parts: habits.categories.map((c) => ({
        label: c.category[0].toUpperCase() + c.category.slice(1),
        value: c.count,
      })),
    })
  }
  if (habits.checkIns >= 3) {
    const peak = peakOf(habits.byWeekday)
    add({
      id: 'habit-day',
      kind: 'bars',
      tone: 'gold',
      kicker: 'Habit rhythm',
      title: `${WEEKDAYS[peak]}s are your habit day`,
      bars: habits.byWeekday.map((value, i) => ({
        label: WEEKDAYS[i][0],
        value,
      })),
      peak,
    })
  }
  if (habits.bestStreak && habits.bestStreak.count > 1) {
    const ever = habits.longestEver
    add({
      id: 'streak',
      kind: 'stat',
      tone: 'ember',
      kicker: 'Best streak',
      value: habits.bestStreak.count.toLocaleString('en'),
      label: 'days in a row',
      line: `${habits.bestStreak.title} was your longest run ${during}.${
        ever && ever.count > habits.bestStreak.count
          ? ` The all-time record is ${ever.count} days on ${ever.title}.`
          : ''
      }`,
    })
  }
  if (habits.mostImproved)
    add({
      id: 'improved',
      kind: 'stat',
      tone: 'moss',
      kicker: 'Most improved',
      value: `+${habits.mostImproved.count}`,
      label:
        habits.mostImproved.count === 1 ? 'more check-in' : 'more check-ins',
      line: `${habits.mostImproved.title} grew the most since last ${period}.`,
    })
  if (habits.focus.possible)
    add({
      id: 'focus',
      kind: 'stat',
      tone: 'tide',
      kicker: 'Focus habits',
      value: `${pct(habits.focus.done, habits.focus.possible)}%`,
      label: 'of your focus habits kept',
      line: `${habits.focus.done} of ${habits.focus.possible} for the habits your plan's rest block uses.`,
    })

  // ── Habits to break ──
  if (breaking?.perHabit.length) {
    add({
      id: 'clean-days',
      kind: 'stat',
      tone: 'moss',
      kicker: 'Breaking habits',
      value: breaking.cleanDays.toLocaleString('en'),
      label: breaking.cleanDays === 1 ? 'clean day' : 'clean days',
      line: breaking.slips
        ? `${plural(breaking.slips, 'slip')} across ${plural(breaking.active, 'habit')} to break, ${versus(breaking.slips, breaking.slipsPrev, period)}.`
        : `Not one slip across ${plural(breaking.active, 'habit')} to break.`,
    })
    const best = breaking.perHabit[0]
    add({
      id: 'breaking',
      kind: 'rank',
      tone: 'ink',
      kicker: 'Holding the line',
      title:
        best.possible && !best.slips
          ? `${best.title}: not one slip`
          : `${best.title} held best, ${plural(best.best, 'day')} clean in a row`,
      rows: breaking.perHabit.slice(0, 5).map((h) => ({
        title: h.title,
        detail: `${h.clean} of ${plural(h.possible, 'day')} clean`,
        ratio: h.possible ? h.clean / h.possible : 0,
      })),
    })
  }
  if (breaking?.reasons.length) {
    const lead = breaking.reasons[0]
    add({
      id: 'triggers',
      kind: 'rank',
      tone: 'plum',
      kicker: 'What tripped you up',
      title: `Most slips came from “${lead.title}”`,
      line: 'Knowing the trigger is half of beating it.',
      rows: breaking.reasons.map((r) => ({
        title: r.title,
        detail: plural(r.count, 'slip'),
        ratio: r.count / lead.count,
      })),
    })
  }

  // ── Plans ──
  if (plans.accepted + plans.denied + plans.ignored) {
    const skipped = plans.denied + plans.ignored
    add({
      id: 'plans',
      kind: 'stat',
      tone: 'ink',
      kicker: '3-3-3',
      value: plans.accepted.toLocaleString('en'),
      label: plans.accepted === 1 ? 'day planned' : 'days planned',
      line:
        [
          plans.streak > 1 ? `A ${plans.streak}-day planning streak.` : '',
          skipped ? `${plural(skipped, 'draft')} went unused.` : '',
        ]
          .filter(Boolean)
          .join(' ') || undefined,
    })
  }
  if (plans.planned)
    add({
      id: 'follow-through',
      kind: 'split',
      tone: 'ember',
      kicker: 'Plan vs reality',
      title: `${pct(plans.doneOnDay, plans.planned)}% of planned tasks got done on the day`,
      line: plans.deep
        ? `${plans.deepHigh} of ${plural(plans.deep, 'deep-work slot')} went to high-priority tasks.`
        : undefined,
      parts: [
        { label: 'On the day', value: plans.doneOnDay },
        { label: 'Later', value: plans.done - plans.doneOnDay },
        { label: 'Not yet', value: plans.planned - plans.done },
      ].filter((p) => p.value),
    })
  if (plans.rest)
    add({
      id: 'rest',
      kind: 'stat',
      tone: 'moss',
      kicker: 'Rest block',
      value: `${pct(plans.restDone, plans.rest)}%`,
      label: 'of planned habits done',
      line: `${plans.restDone} of ${plural(plans.rest, 'habit')} from your plans' last three hours.`,
    })

  // ── Focus ──
  if (focus && focus.minutes >= 1) {
    const change = Math.round(focus.minutes - focus.minutesPrev)
    add({
      id: 'focus-time',
      kind: 'stat',
      tone: 'ember',
      kicker: 'Focus',
      value: hoursAndMinutes(focus.minutes),
      label: 'of real focus',
      line: [
        `${plural(focus.pomos, 'pomodoro')} seen through`,
        focus.minutesPrev
          ? change >= 0
            ? `${hoursAndMinutes(change)} more than last ${period}`
            : `${hoursAndMinutes(-change)} less than last ${period}`
          : '',
      ]
        .filter(Boolean)
        .join(', ')
        .concat('.'),
    })
    if (focus.tasks.length) {
      const lead = focus.tasks[0]
      add({
        id: 'focus-tasks',
        kind: 'rank',
        tone: 'ink',
        kicker: 'Where your focus went',
        title: `${pct(lead.minutes, focus.minutes)}% went to “${lead.title}”`,
        line: focus.unassignedMinutes
          ? `${hoursAndMinutes(focus.unassignedMinutes)} had no task attached.`
          : undefined,
        rows: focus.tasks.slice(0, 5).map((task) => ({
          title: task.title,
          detail: `${hoursAndMinutes(task.minutes)}, ${plural(task.pomos, 'pomodoro')}`,
          ratio: task.minutes / lead.minutes,
        })),
      })
    }
    if (focus.minutes >= 60) {
      const peak = peakOf(focus.byHour)
      add({
        id: 'focus-hour',
        kind: 'bars',
        tone: 'plum',
        kicker: 'Your golden hour',
        title: `You focus best around ${hourLabel(peak)}`,
        line: `${hoursAndMinutes(focus.byHour[peak])} started in that hour.`,
        bars: focus.byHour.map((value, i) => ({
          label: i % 6 === 0 ? hourLabel(i) : '',
          value,
        })),
        peak,
      })
    }
    if (focus.pomos + focus.stopped >= 3)
      add({
        id: 'focus-kept',
        kind: 'split',
        tone: 'moss',
        kicker: 'Staying with it',
        title: `You saw out ${pct(focus.pomos, focus.pomos + focus.stopped)}% of your blocks`,
        line:
          focus.streak > 1
            ? `And focused ${plural(focus.streak, 'day')} in a row.`
            : undefined,
        parts: [
          { label: 'Finished', value: focus.pomos },
          { label: 'Cut short', value: focus.stopped },
        ].filter((p) => p.value),
      })
    if (focus.deepDays)
      add({
        id: 'focus-deep',
        kind: 'stat',
        tone: 'gold',
        kicker: 'First 3 hours',
        value: `${focus.deepHit} of ${focus.deepDays}`,
        label: 'tracked mornings reached the goal',
        line: 'The hours you gave to the one task that mattered most.',
      })
  }

  // ── Notes ──
  if (notes.sent)
    add({
      id: 'notes',
      kind: 'stat',
      tone: 'plum',
      kicker: 'From brainstorm to task',
      value: notes.sent.toLocaleString('en'),
      label: notes.sent === 1 ? 'idea became a task' : 'ideas became tasks',
      line: `${notes.finished} done already.${notes.top ? ` Most came from “${notes.top.title}”.` : ''}`,
    })

  // ── Stoic challenge ──
  if (stoic?.done)
    add({
      id: 'stoic',
      kind: 'stat',
      tone: 'ink',
      kicker: 'Stoic tests',
      value: `${stoic.done} of ${stoic.given}`,
      label: 'Stoic challenges met',
      line:
        [
          stoic.streak > 1 ? `${plural(stoic.streak, 'day')} in a row at best.` : '',
          stoic.average
            ? `You graded ${plural(stoic.reviewed, 'day')}, ${stoic.average} on average.`
            : '',
        ]
          .filter(Boolean)
          .join(' ') || 'Every setback was a test, and you sat it.',
    })

  // ── Wrap-up ──
  const you = persona(wrap.stats)
  add({
    id: 'persona',
    kind: 'persona',
    tone: 'gold',
    kicker: `Your ${noun} in one word`,
    ...you,
  })
  const rows = [
    { label: 'Tasks done', value: tasks.completed.toLocaleString('en') },
    { label: 'Check-ins', value: habits.checkIns.toLocaleString('en') },
  ]
  if (habits.bestStreak)
    rows.push({
      label: 'Best streak',
      value: plural(habits.bestStreak.count, 'day'),
    })
  if (breaking?.perHabit.length)
    rows.push({ label: 'Clean days', value: String(breaking.cleanDays) })
  if (focus && focus.minutes >= 1)
    rows.push({ label: 'Focus', value: hoursAndMinutes(focus.minutes) })
  if (tasks.completed >= 2)
    rows.push({ label: 'Power day', value: WEEKDAYS[peakOf(tasks.byWeekday)] })
  if (plans.accepted)
    rows.push({ label: 'Days planned', value: String(plans.accepted) })
  if (stoic?.done)
    rows.push({ label: 'Stoic tests', value: `${stoic.done} of ${stoic.given}` })
  rows.push({ label: 'You were', value: you.title })
  add({
    id: 'summary',
    kind: 'summary',
    tone: 'ink',
    kicker: range,
    title: live ? `Your ${noun} so far` : `That was your ${noun}`,
    rows,
  })
  return cards
}
