/**
 * ── The Stoic challenges ──
 *
 * One a day, drawn from William B. Irvine's "The Stoic Challenge". Both apps
 * and the server read this list, so a challenge's ID must never change once
 * shipped: days point at it. Add new ones with new IDs.
 */

export type ChallengeGroup =
  | 'test'
  | 'frame'
  | 'anger'
  | 'worse'
  | 'body'
  | 'fear'
  | 'adventure'
  | 'failure'
  | 'setup'
  | 'death'

/** Do it today; wait for the moment it names; or think and write. */
export type ChallengeKind = 'do' | 'watch' | 'reflect'

export type Challenge = {
  id: string
  group: ChallengeGroup
  kind: ChallengeKind
  /** 1 easy, 2 medium, 3 hard. */
  level: 1 | 2 | 3
  text: string
}

export const GROUPS: Record<ChallengeGroup, { title: string; lesson: string }> = {
  test: {
    title: 'The Stoic test',
    lesson: 'Treat a setback as a test of your calm and your ingenuity, set for your own good.',
  },
  frame: {
    title: 'Reframing',
    lesson: 'You can’t choose the painting, but you choose its frame.',
  },
  anger: {
    title: 'Anger and other people',
    lesson: 'Anger costs you more than whatever caused it. Go easy on one another.',
  },
  worse: {
    title: 'It could be worse',
    lesson: 'A flicker of how things could be worse makes what you have feel new.',
  },
  body: {
    title: 'Toughness: body',
    lesson: 'Choose a little discomfort, and less of life will discomfort you.',
  },
  fear: {
    title: 'Toughness: fear',
    lesson: 'Familiarity breeds comfort. Meet your fears in measured doses.',
  },
  adventure: {
    title: 'Adventures and Lazy Bill',
    lesson: 'Go where setbacks happen, and take one more stroke.',
  },
  failure: {
    title: 'Failure and obstacles',
    lesson: 'Failures you expect are obstacles, not setbacks. Worse is never trying.',
  },
  setup: {
    title: 'Setups and good fortune',
    lesson: 'Take good fortune in your stride, the way you take bad.',
  },
  death: {
    title: 'The last time',
    lesson: 'Everything you do, you will one day do for the last time.',
  },
}

export const KINDS: Record<ChallengeKind, string> = {
  do: 'Do',
  watch: 'Watch for',
  reflect: 'Reflect',
}

export const LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard' } as const

const c = (
  id: string,
  group: ChallengeGroup,
  kind: ChallengeKind,
  level: Challenge['level'],
  text: string,
): Challenge => ({ id, group, kind, level, text })

export const CHALLENGES: Array<Challenge> = [
  // ── The Stoic test (ch. 9–10) ──
  c('test-1', 'test', 'watch', 1, 'The next time something goes wrong today, say “This is a test” within 5 seconds.'),
  c('test-2', 'test', 'watch', 1, 'Grade your response to today’s first setback in two parts: the workaround you found, and how calm you stayed.'),
  c('test-3', 'test', 'watch', 3, 'Go for an A: when a setback hits, try to feel a little eager, like a firefighter finally called to a fire.'),
  c('test-4', 'test', 'watch', 2, 'If you curse or snap on reflex, reframe it as a test straight away. The reflex is fine; staying in it isn’t.'),
  c('test-5', 'test', 'watch', 2, 'When a bug, failed build or broken tool stops you, list 3 workarounds before you choose one.'),
  c('test-6', 'test', 'watch', 1, 'At the first setback, say “Well played” to the imaginary test-giver, and mean it a little.'),
  c('test-7', 'test', 'watch', 2, 'Spot a setback within a setback today, and admire how clever the test was.'),
  c('test-8', 'test', 'reflect', 1, 'Grade how you handled a recent setback. What would an A have looked like?'),

  // ── Reframing (ch. 7) ──
  c('frame-1', 'frame', 'watch', 1, 'When someone lets you down, assume incompetence or a bad day before you assume malice.'),
  c('frame-2', 'frame', 'watch', 2, 'When you’re refused something, picture the other obligations the person is juggling.'),
  c('frame-3', 'frame', 'watch', 2, 'In the middle of a setback, ask: “What story do I want to tell about this later?” Then act so it’s true.'),
  c('frame-4', 'frame', 'watch', 1, 'Find one thing to laugh about in today’s biggest annoyance.'),
  c('frame-5', 'frame', 'do', 2, 'Turn today’s hardest task into a game: every small step forward scores a point.'),
  c('frame-6', 'frame', 'watch', 2, 'When a group starts complaining, be the one who suggests “the beer”: a light, practical next step.'),
  c('frame-7', 'frame', 'reflect', 1, 'Write one thing that bothers you in a frame that makes it neutral, or funny.'),
  c('frame-8', 'frame', 'watch', 2, 'When something feels unfair, ask whether it’s simply part of a game you chose to play.'),

  // ── Anger and other people (ch. 1–2, 8) ──
  c('anger-1', 'anger', 'do', 3, 'Go the whole day without complaining, out loud or in a message.'),
  c('anger-2', 'anger', 'watch', 2, 'When anger rises, name it and ask: “Is this worth what it costs me?”'),
  c('anger-3', 'anger', 'watch', 1, 'Don’t shout at a screen, a driver or a politician today. Only you can hear it.'),
  c('anger-4', 'anger', 'reflect', 2, 'List 3 ways you made someone’s day harder this week, on purpose or not.'),
  c('anger-5', 'anger', 'watch', 2, 'When someone vents a setback to you, help them find a workaround instead of sharing their anger.'),
  c('anger-6', 'anger', 'reflect', 3, 'Find an old grudge that still flares up, and decide whether to put it down for good.'),
  c('anger-7', 'anger', 'watch', 3, 'If someone only moves when pushed, act firm without getting angry: Seneca’s “feigned anger”.'),

  // ── It could be worse (ch. 6) ──
  c('worse-1', 'worse', 'do', 1, 'For 5 seconds, imagine losing a close friend. Then get in touch with them.'),
  c('worse-2', 'worse', 'do', 1, 'Close your eyes for a minute and imagine a world without colour. Then really look around.'),
  c('worse-3', 'worse', 'watch', 1, 'While you wait for something slow, think of someone for whom this would be a luxury.'),
  c('worse-4', 'worse', 'reflect', 2, 'Remember someone who’s gone, and be grateful they were in your life rather than only grieving that they’ve left it.'),
  c('worse-5', 'worse', 'watch', 1, 'At the next inconvenience, ask: “What would my great-grandparents make of this problem?”'),
  c('worse-6', 'worse', 'do', 1, 'Use something ordinary, like running water, your phone or your legs, and think “this could have been missing”.'),
  c('worse-7', 'worse', 'do', 2, 'For a few seconds, imagine losing your home or your job. Then carry on with your day.'),
  c('worse-8', 'worse', 'reflect', 1, 'Write down 3 things you’ve stopped noticing that you would badly miss.'),

  // ── Toughness: body (ch. 13) ──
  c('body-1', 'body', 'do', 2, 'Take a cold shower, or a colder one than usual.'),
  c('body-2', 'body', 'do', 2, 'Skip snacks between meals today, and notice which hunger is real and which is boredom.'),
  c('body-3', 'body', 'do', 1, 'Spend a little time outside slightly underdressed for the weather.'),
  c('body-4', 'body', 'do', 1, 'Take the stairs, walk instead of driving, or add a hard set to your exercise.'),
  c('body-5', 'body', 'do', 2, 'Eat one plain meal and ask Seneca’s question: “Is this what I used to dread?”'),
  c('body-6', 'body', 'do', 3, 'Skip one meal today, if that’s safe for your health.'),
  c('body-7', 'body', 'do', 2, 'Give up one comfort for the day: music while you work, the fan or AC, or your pillow.'),
  c('body-8', 'body', 'do', 1, 'Save a treat for later in the week, so it tastes better when you have it.'),

  // ── Toughness: fear (ch. 13) ──
  c('fear-1', 'fear', 'do', 2, 'Do one small thing you’ve been avoiding because it makes you nervous.'),
  c('fear-2', 'fear', 'do', 2, 'Speak up once today, in a meeting, a call or a group chat, where you’d normally stay quiet.'),
  c('fear-3', 'fear', 'do', 2, 'Make the call or send the message you’ve been putting off.'),
  c('fear-4', 'fear', 'do', 3, 'Ask for something you expect to be refused.'),
  c('fear-5', 'fear', 'do', 2, 'Show someone unfinished work and ask for honest feedback.'),
  c('fear-6', 'fear', 'reflect', 1, 'Name one fear, and write the next small step that would make it a little less scary.'),

  // ── Adventures and Lazy Bill (ch. 11) ──
  c('adventure-1', 'adventure', 'watch', 2, 'When the voice says “just stop”, do one more: one more rep, one more commit, one more page.'),
  c('adventure-2', 'adventure', 'do', 2, 'Spend 20 minutes learning something you’re bad at.'),
  c('adventure-3', 'adventure', 'do', 1, 'Take a route, a tool or a way of working you’ve never used before.'),
  c('adventure-4', 'adventure', 'do', 3, 'Put yourself somewhere surprises are likely today, and meet whatever comes.'),
  c('adventure-5', 'adventure', 'do', 2, 'Finish a focus block without a single break, however many times Lazy Bill speaks up.'),
  c('adventure-6', 'adventure', 'do', 2, 'When you face two options today, choose the harder one on purpose.'),
  c('adventure-7', 'adventure', 'reflect', 1, 'Plan one adventure for this month, like a trip, a race or a new skill, and add it as a todo.'),

  // ── Failure and obstacles (ch. 12) ──
  c('failure-1', 'failure', 'do', 3, 'Collect a “no” today: ask, pitch or apply for something.'),
  c('failure-2', 'failure', 'do', 1, 'Break one big, scary goal into steps small enough to finish today.'),
  c('failure-3', 'failure', 'do', 2, 'Ship something imperfect instead of polishing it again.'),
  c('failure-4', 'failure', 'reflect', 2, 'Name a recent failure honestly, and write what it taught you.'),
  c('failure-5', 'failure', 'do', 1, 'Before you start something hard, list the obstacles you expect, so they become hurdles, not setbacks.'),
  c('failure-6', 'failure', 'reflect', 2, 'What haven’t you tried because you were afraid of failing?'),

  // ── Setups and good fortune (ch. 14) ──
  c('setup-1', 'setup', 'do', 2, 'Keep a win to yourself today. Don’t announce it.'),
  c('setup-2', 'setup', 'watch', 2, 'If something goes very well, give luck the credit out loud and stay level.'),
  c('setup-3', 'setup', 'reflect', 1, 'Things are going smoothly. What setup might the Stoic gods be preparing?'),
  c('setup-4', 'setup', 'watch', 2, 'Take today’s good news as calmly as you would take bad news.'),

  // ── The last time (ch. 15) ──
  c('death-1', 'death', 'do', 1, 'During one ordinary activity, think: “This could be the last time I do this.”'),
  c('death-2', 'death', 'do', 1, 'Do one routine chore as your older self would remember it: a thing they’d love to do again.'),
  c('death-3', 'death', 'do', 2, 'Thank someone who helped you and was never properly thanked.'),
  c('death-4', 'death', 'do', 2, 'Tell someone you love that you love them.'),
  c('death-5', 'death', 'reflect', 3, 'If your life were published today, what important loose end would you tie up first?'),
  c('death-6', 'death', 'do', 1, 'Take one thing you would usually rush through, and enjoy all of it.'),
]

const BY_ID = new Map(CHALLENGES.map((challenge) => [challenge.id, challenge]))

export const challengeOf = (id: string) => BY_ID.get(id)

export const GRADES = ['A', 'B', 'C', 'D', 'F'] as const
export type Grade = (typeof GRADES)[number]

/** A grade as points, A = 4 down to F = 0, for averages. */
export const POINTS: Record<Grade, number> = { A: 4, B: 3, C: 2, D: 1, F: 0 }

/** The nearest grade to an average of points. */
export const gradeOf = (points: number): Grade =>
  points >= 3.5 ? 'A' : points >= 2.5 ? 'B' : points >= 1.5 ? 'C' : points >= 0.5 ? 'D' : 'F'

/**
 * The challenge is drawn as a bronze tablet gone green with age, the same in
 * light and dark, so it stands apart from the paper dockets around it.
 */
export const TABLET = {
  patina: '#1F4A45',
  /** Raised surfaces on the tablet: the secondary button, the done seal. */
  patinaLight: '#2B5F57',
  brass: '#C9A86A',
  /** The inscription. */
  stone: '#F1EADB',
  /** Quieter lines: the lesson, the status. */
  faded: '#9FBDB5',
} as const
