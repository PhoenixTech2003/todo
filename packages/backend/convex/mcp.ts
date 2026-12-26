import { McpServer, tool } from '@convex-dev/mcp'
import { v } from 'convex/values'
import { components, internal } from './_generated/api'
import { recurrenceValidator } from './todos/recurrence'
import { silenceLengthValidator } from './todos/silence'

/**
 * To-do as a remote MCP server at `<CONVEX_SITE_URL>/mcp`. Agents act as the
 * person who approved them on the web app's /connect/agent page; every tool
 * passes that person's ID to the internal functions in agent/, and every
 * write runs the same action the app's screens do.
 */

const read = { readOnlyHint: true, openWorldHint: false } as const
const edit = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const
const add = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const
const remove = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const
/** Reaches the linked Notes or Money app. */
const linked = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const
const limit = (value: number | undefined, fallback: number, max: number) =>
  Math.min(Math.max(Math.floor(value ?? fallback), 1), max)

const priority = v.union(
  v.literal('high'),
  v.literal('medium'),
  v.literal('low'),
  v.literal('none'),
)
const due = 'YYYY-MM-DD, or YYYY-MM-DDTHH:mm for a time'
const reminders = v.array(v.string())
const remindersHelp = 'Push reminders to the phone app, each YYYY-MM-DDTHH:mm'
const slots = {
  deep: v.array(v.string()),
  important: v.array(v.string()),
  rest: v.array(v.string()),
}
const lists = v.optional(
  v.array(v.object({ noteId: v.string(), listId: v.string() })),
)

export const mcp: McpServer = new McpServer(components.mcp, {
  name: 'todo',
  title: 'To-do',
  version: '1.0.0',
  instructions:
    "The user's to-do app: workspaces hold lists, lists hold tasks (todos) with subtasks; tasks without a list are in the inbox. " +
    'It also tracks habits (to build, with check-ins, or to break, with slips) and drafts a daily 3-3-3 plan: one deep-work task, ' +
    'three important tasks and three focus habits, and runs a pomodoro timer shared by every device, whose breaks show quotes the user keeps, and gives a daily Stoic challenge with an evening review. Start with overview for today, the time zone and the IDs of workspaces and lists. ' +
    "Dates and times are on the user's clock. Completing a recurring task creates its next occurrence and completing every subtask " +
    'completes the task, as in the app. Delete tools cannot be undone, so only use them when the user asked.',
  consentUrl: `${process.env.SITE_URL}/connect/agent`,
  scopes: {
    'todo:read': 'See your tasks, lists, habits, plans, wraps and focus time',
    'todo:write':
      'Add, change, complete and delete your tasks, lists and habits, plan your days, run the focus timer and log your Stoic challenges',
  },
  tools: {
    overview: tool({
      description:
        "Today's date, the time zone, every workspace with its lists and open task counts, and which apps are linked.",
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, _args, user) =>
        ctx.runQuery(internal.agent.queries.overview, { owner: user.userId }),
    }),
    list_todos: tool({
      description:
        'Tasks soonest due first. Filter by a list ID ("inbox" for tasks without one), status (default open: pending or overdue), ' +
        'due dates from/to (YYYY-MM-DD), words in the title and description, or silenced (true for only silenced repeating tasks, false to leave them out).',
      args: {
        listId: v.optional(v.string()),
        status: v.optional(
          v.union(
            v.literal('open'),
            v.literal('pending'),
            v.literal('overdue'),
            v.literal('completed'),
            v.literal('all'),
          ),
        ),
        from: v.optional(v.string()),
        to: v.optional(v.string()),
        search: v.optional(v.string()),
        silenced: v.optional(v.boolean()),
        limit: v.optional(v.number()),
      },
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, args, user) =>
        ctx.runQuery(internal.agent.queries.todos, {
          owner: user.userId,
          ...args,
          status: args.status ?? 'open',
          limit: limit(args.limit, 50, 200),
        }),
    }),
    get_todo: tool({
      description:
        'One task with its description, reminders and subtasks (open first, then by priority and due date, as the app lists them).',
      args: { todoId: v.string() },
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, args, user) =>
        ctx.runQuery(internal.agent.queries.todo, {
          owner: user.userId,
          ...args,
        }),
    }),
    list_habits: tool({
      description:
        'Every habit, with its reminder, whether it is a focus habit, and its check-ins (or slips) over the last days (default 14).',
      args: { days: v.optional(v.number()) },
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, args, user) =>
        ctx.runQuery(internal.agent.queries.habits, {
          owner: user.userId,
          days: limit(args.days, 14, 366),
        }),
    }),
    get_plans: tool({
      description:
        "Today's and tomorrow's 3-3-3 plans and the evening draft time. Slots hold candidate keys (todo:<id> or note:<note>:<entry>) " +
        'and rest holds habit IDs; candidates are the tasks a slot can take.',
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, _args, user) =>
        ctx.runQuery(internal.agent.queries.plans, { owner: user.userId }),
    }),
    list_wraps: tool({
      description:
        'The finished weekly, monthly and yearly wraps (summaries of what got done), newest first.',
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, _args, user) =>
        ctx.runQuery(internal.agent.queries.wraps, { owner: user.userId }),
    }),
    get_wrap: tool({
      description:
        "One wrap's stats and story cards, by the ID from list_wraps.",
      args: { wrapId: v.string() },
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, args, user) =>
        ctx.runQuery(internal.agent.queries.wrap, {
          owner: user.userId,
          ...args,
        }),
    }),
    linked_apps: tool({
      description:
        'What the linked Notes app (brainstorming tasks not yet in To-do) and Money app (bills and loan repayments due) last sent; null when not linked.',
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, _args, user) =>
        ctx.runQuery(internal.agent.queries.linked, { owner: user.userId }),
    }),

    create_workspace: tool({
      description: 'Add a workspace.',
      args: { title: v.string() },
      annotations: add,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.createWorkspace, {
          owner: user.userId,
          ...args,
        }),
    }),
    rename_workspace: tool({
      description: 'Rename a workspace.',
      args: { workspaceId: v.string(), title: v.string() },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.renameWorkspace, {
          owner: user.userId,
          ...args,
        }),
    }),
    delete_workspace: tool({
      description: 'Delete a workspace with all its lists and their tasks.',
      args: { workspaceId: v.string() },
      annotations: remove,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.deleteWorkspace, {
          owner: user.userId,
          ...args,
        }),
    }),
    create_list: tool({
      description: 'Add a list to a workspace.',
      args: { workspaceId: v.string(), title: v.string() },
      annotations: add,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.createList, {
          owner: user.userId,
          ...args,
        }),
    }),
    rename_list: tool({
      description: 'Rename a list.',
      args: { listId: v.string(), title: v.string() },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.renameList, {
          owner: user.userId,
          ...args,
        }),
    }),
    delete_list: tool({
      description: 'Delete a list and its tasks.',
      args: { listId: v.string() },
      annotations: remove,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.deleteList, {
          owner: user.userId,
          ...args,
        }),
    }),

    create_todo: tool({
      description:
        `Add a task, to a list or (without listId) the inbox. due is ${due}; recurrence needs a due date, ` +
        'e.g. {"freq":"weekly","interval":1,"weekdays":[1,3]} (0 = Sunday).',
      args: {
        title: v.string(),
        listId: v.optional(v.string()),
        due: v.optional(v.string()),
        priority: v.optional(priority),
        recurrence: v.optional(recurrenceValidator),
        reminders: v.optional(reminders),
        description: v.optional(v.string()),
      },
      annotations: add,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.createTodo, {
          owner: user.userId,
          ...args,
        }),
    }),
    update_todo: tool({
      description:
        `Change a task: only what you send changes. due (${due}) or recurrence null takes it off; listId null moves it to the inbox; ` +
        `reminders replaces them (${remindersHelp}). Editing the title, due date, priority or recurrence reopens a completed task, as the app does.`,
      args: {
        todoId: v.string(),
        title: v.optional(v.string()),
        due: v.optional(v.union(v.string(), v.null())),
        priority: v.optional(priority),
        recurrence: v.optional(v.union(recurrenceValidator, v.null())),
        listId: v.optional(v.union(v.string(), v.null())),
        reminders: v.optional(reminders),
        description: v.optional(v.union(v.string(), v.null())),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.updateTodo, {
          owner: user.userId,
          ...args,
        }),
    }),
    set_todo_status: tool({
      description:
        'Complete or reopen a task. Completing ticks its subtasks and, for a recurring task, adds the next occurrence.',
      args: {
        todoId: v.string(),
        status: v.union(
          v.literal('pending'),
          v.literal('completed'),
          v.literal('overdue'),
        ),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.setTodoStatus, {
          owner: user.userId,
          ...args,
        }),
    }),
    reschedule_todo: tool({
      description:
        'Move a task to another day (YYYY-MM-DD), keeping its time and moving its reminders with it.',
      args: { todoId: v.string(), dueDate: v.string() },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.moveTodoToDate, {
          owner: user.userId,
          ...args,
        }),
    }),
    skip_todo: tool({
      description:
        'Skip a repeating task for today: it moves to its next date after today without counting as done. Skipping the last occurrence of a series removes it.',
      args: { todoId: v.string() },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.skipTodoOccurrence, {
          owner: user.userId,
          ...args,
        }),
    }),
    catch_up_todo: tool({
      description:
        'Catch up an overdue repeating task: skip every missed date and move it to its first date from today on, without counting it as done.',
      args: { todoId: v.string() },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.catchUpTodo, {
          owner: user.userId,
          ...args,
        }),
    }),
    silence_todo: tool({
      description:
        'Silence a repeating task: it is not due and sends no reminders until the silence is over, then returns on the next date of its pattern. ' +
        'length is {"kind":"until","date":"YYYY-MM-DD"}, {"kind":"for","amount":10,"unit":"days"} (or weeks, months, years), ' +
        '{"kind":"times","count":3} for its next 3 dates, or {"kind":"always"} until resumed. Silencing it again replaces the length.',
      args: { todoId: v.string(), length: silenceLengthValidator },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.silenceTodo, {
          owner: user.userId,
          ...args,
        }),
    }),
    resume_todo: tool({
      description:
        'End the silence of a repeating task early: it is due again on its first date from today on.',
      args: { todoId: v.string() },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.resumeTodo, {
          owner: user.userId,
          ...args,
        }),
    }),
    delete_todo: tool({
      description: 'Delete a task and its subtasks.',
      args: { todoId: v.string() },
      annotations: remove,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.deleteTodo, {
          owner: user.userId,
          ...args,
        }),
    }),
    add_subtask: tool({
      description: `Add a subtask to a task. due is ${due}; priority orders it among its siblings, as a task's does.`,
      args: {
        todoId: v.string(),
        title: v.string(),
        description: v.optional(v.string()),
        due: v.optional(v.string()),
        priority: v.optional(priority),
        reminders: v.optional(reminders),
      },
      annotations: add,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.addSubTask, {
          owner: user.userId,
          ...args,
        }),
    }),
    update_subtask: tool({
      description: `Change a subtask: only what you send changes; due or description null takes it off. ${remindersHelp}.`,
      args: {
        subTaskId: v.string(),
        title: v.optional(v.string()),
        description: v.optional(v.union(v.string(), v.null())),
        due: v.optional(v.union(v.string(), v.null())),
        priority: v.optional(priority),
        reminders: v.optional(reminders),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.updateSubTask, {
          owner: user.userId,
          ...args,
        }),
    }),
    set_subtask_completed: tool({
      description:
        'Tick a subtask off or untick it. Ticking the last one completes its task.',
      args: { subTaskId: v.string(), completed: v.boolean() },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.setSubTaskCompleted, {
          owner: user.userId,
          ...args,
        }),
    }),
    delete_subtask: tool({
      description: 'Delete a subtask.',
      args: { subTaskId: v.string() },
      annotations: remove,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.deleteSubTask, {
          owner: user.userId,
          ...args,
        }),
    }),

    create_habit: tool({
      description:
        'Add a habit to build (default) or, with goal "break", one to break, which is always daily and logs slips.',
      args: {
        title: v.string(),
        description: v.optional(v.string()),
        frequency: v.union(v.literal('daily'), v.literal('weekly')),
        category: v.union(
          v.literal('health'),
          v.literal('fitness'),
          v.literal('learning'),
          v.literal('mindfulness'),
          v.literal('productivity'),
          v.literal('social'),
          v.literal('creative'),
          v.literal('other'),
        ),
        goal: v.optional(v.union(v.literal('build'), v.literal('break'))),
      },
      annotations: add,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.createHabit, {
          owner: user.userId,
          ...args,
        }),
    }),
    log_habit: tool({
      description:
        'Check a habit in for a day (YYYY-MM-DD), or with completed false take the check-in back. For a habit to break this logs a slip; ' +
        'reason (under 120 characters) says what led to it.',
      args: {
        habitId: v.string(),
        date: v.string(),
        completed: v.boolean(),
        reason: v.optional(v.union(v.string(), v.null())),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.logHabit, {
          owner: user.userId,
          ...args,
        }),
    }),
    set_habit_reminder: tool({
      description:
        'Set the daily reminder (HH:mm) and the weekdays it rings (0 = Sunday; none means every day); a null time turns it off.',
      args: {
        habitId: v.string(),
        reminderTime: v.union(v.string(), v.null()),
        reminderDays: v.optional(v.array(v.number())),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.setHabitReminder, {
          owner: user.userId,
          ...args,
        }),
    }),
    set_habit_focus: tool({
      description:
        "Make a habit to build one of the (at most three) focus habits the plan's rest block uses, or take it out.",
      args: { habitId: v.string(), focus: v.boolean() },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.setHabitFocus, {
          owner: user.userId,
          ...args,
        }),
    }),
    delete_habit: tool({
      description: 'Delete a habit and its history.',
      args: { habitId: v.string() },
      annotations: remove,
      scope: 'todo:write',
      handler: async (ctx, args, user) =>
        ctx.runMutation(internal.agent.mutations.deleteHabit, {
          owner: user.userId,
          ...args,
        }),
    }),

    draft_plan: tool({
      description:
        'Draft (or redraft) the 3-3-3 plan for a day (YYYY-MM-DD), today or later. An accepted plan stays as it is. Read it with get_plans.',
      args: { date: v.string() },
      annotations: add,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runAction(internal.agent.actions.draftPlan, {
          owner: user.userId,
          ...args,
        })
        return ctx.runQuery(internal.agent.queries.plans, {
          owner: user.userId,
        })
      },
    }),
    update_plan: tool({
      description:
        "Set a plan's slots whole: deep (at most 1) and important (at most 3) take candidate keys, rest (at most 3) habit IDs. " +
        'For an accepted plan taking tasks from Notes whose note has no list, give lists: [{noteId, listId}].',
      args: { planId: v.string(), ...slots, lists },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, { planId, lists, ...input }, user) => {
        const plan = await ctx.runQuery(internal.agent.queries.plan, {
          owner: user.userId,
          planId,
        })
        const fromNotes = [...input.deep, ...input.important].some(
          (key) => key.startsWith('note:') || key.startsWith('notesub:'),
        )
        if (plan.status === 'accepted' && fromNotes)
          await ctx.runAction(internal.agent.actions.updateAcceptedPlanFor, {
            owner: user.userId,
            planId: plan._id,
            ...input,
            lists,
          })
        else
          await ctx.runMutation(internal.agent.mutations.updatePlanSlots, {
            owner: user.userId,
            planId: plan._id,
            ...input,
          })
        return 'Saved'
      },
    }),
    accept_plan: tool({
      description:
        'Accept a draft: its Notes tasks move into To-do, and picked tasks without a due date fall due that day. ' +
        'A Notes task whose note has no list needs lists: [{noteId, listId}] (needsList in get_plans).',
      args: { planId: v.string(), lists },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, { planId, lists }, user) => {
        const plan = await ctx.runQuery(internal.agent.queries.plan, {
          owner: user.userId,
          planId,
        })
        await ctx.runAction(internal.agent.actions.acceptPlanFor, {
          owner: user.userId,
          planId: plan._id,
          lists,
        })
        return 'Accepted'
      },
    }),
    discard_plan: tool({
      description: 'Discard a draft plan.',
      args: { planId: v.string() },
      annotations: remove,
      scope: 'todo:write',
      handler: async (ctx, { planId }, user) => {
        const plan = await ctx.runQuery(internal.agent.queries.plan, {
          owner: user.userId,
          planId,
        })
        await ctx.runMutation(internal.agent.mutations.discardPlan, {
          owner: user.userId,
          planId: plan._id,
        })
        return 'Discarded'
      },
    }),
    set_plan_time: tool({
      description:
        "When the evening draft of tomorrow's plan is made, HH:mm on the user's clock.",
      args: { time: v.string() },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.mutations.setPlanTime, {
          owner: user.userId,
          ...args,
        })
        return 'Saved'
      },
    }),

    focus_timer: tool({
      description:
        'The pomodoro timer every device shows: its phase (focus, shortBreak, longBreak), status (idle, running, paused, or waiting ' +
        'for the next phase to be started), the task or subtask it counts towards, minutes left, its settings, progress on the ' +
        "day's first 3 hours (the plan's deep-work task) and today's focus time.",
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, _args, user) =>
        ctx.runQuery(internal.agent.focus.timer, { owner: user.userId }),
    }),
    focus_stats: tool({
      description:
        'Focus time over the week, month or year holding date (YYYY-MM-DD, default today): minutes, pomodoros, streaks, ' +
        'minutes per day and where the time went by task and list, with the period before for comparison.',
      args: {
        period: v.union(
          v.literal('week'),
          v.literal('month'),
          v.literal('year'),
        ),
        date: v.optional(v.string()),
      },
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, args, user) =>
        ctx.runQuery(internal.agent.focus.stats, {
          owner: user.userId,
          ...args,
        }),
    }),
    start_focus: tool({
      description:
        'Start a focus block now, on a task or subtask (taskId, from list_todos or get_todo) or none. Whatever was under way ' +
        "ends and its time is kept. Today's first-3-hours task counts towards them.",
      args: { taskId: v.optional(v.string()) },
      annotations: add,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.focus.start, {
          owner: user.userId,
          ...args,
        })
        return ctx.runQuery(internal.agent.focus.timer, { owner: user.userId })
      },
    }),
    control_focus: tool({
      description:
        'Pause or resume the timer, skip to the next phase, or stop it. A focus block skipped or stopped keeps the time spent.',
      args: {
        action: v.union(
          v.literal('pause'),
          v.literal('resume'),
          v.literal('skip'),
          v.literal('stop'),
        ),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.focus.control, {
          owner: user.userId,
          ...args,
        })
        return ctx.runQuery(internal.agent.focus.timer, { owner: user.userId })
      },
    }),
    set_focus_task: tool({
      description:
        'Change the task or subtask the timer counts towards (null for none); the whole block goes to the one it ends on.',
      args: { taskId: v.union(v.string(), v.null()) },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.focus.assign, {
          owner: user.userId,
          ...args,
        })
        return 'Saved'
      },
    }),
    set_focus_settings: tool({
      description:
        'Change the pomodoro settings: only what you send changes. Minutes for focus (1-180), short (1-60) and long breaks ' +
        '(1-120), a long break every 2-12 pomodoros, whether breaks and focus start on their own, the alert sound, ' +
        'whether breaks show a quote, and whether only favourite quotes show.',
      args: {
        focusMinutes: v.optional(v.number()),
        shortBreakMinutes: v.optional(v.number()),
        longBreakMinutes: v.optional(v.number()),
        longBreakEvery: v.optional(v.number()),
        autoStartBreaks: v.optional(v.boolean()),
        autoStartFocus: v.optional(v.boolean()),
        sound: v.optional(v.boolean()),
        quotes: v.optional(v.boolean()),
        favouriteQuotesOnly: v.optional(v.boolean()),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.focus.updateSettings, {
          owner: user.userId,
          ...args,
        })
        return 'Saved'
      },
    }),

    list_quotes: tool({
      description:
        "The quotes the focus page shows during breaks, one per break: favourites first, then by priority. A break's quote " +
        'is picked at random, higher priority more often; set_focus_settings can turn quotes off or limit them to favourites.',
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx, _args, user) =>
        ctx.runQuery(internal.agent.quotes.list, { owner: user.userId }),
    }),
    add_quote: tool({
      description:
        'Add a quote for the focus breaks, with an optional author or source, priority (default none) and favourite.',
      args: {
        text: v.string(),
        author: v.optional(v.string()),
        priority: v.optional(priority),
        favourite: v.optional(v.boolean()),
      },
      annotations: add,
      scope: 'todo:write',
      handler: async (ctx, args, user) => ({
        quoteId: await ctx.runMutation(internal.agent.quotes.create, {
          owner: user.userId,
          ...args,
        }),
      }),
    }),
    update_quote: tool({
      description:
        "Change a quote (quoteId from list_quotes): only what you send changes; an empty author clears it.",
      args: {
        quoteId: v.string(),
        text: v.optional(v.string()),
        author: v.optional(v.string()),
        priority: v.optional(priority),
        favourite: v.optional(v.boolean()),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.quotes.update, {
          owner: user.userId,
          ...args,
        })
        return 'Saved'
      },
    }),
    delete_quote: tool({
      description: 'Delete a quote for good (quoteId from list_quotes).',
      args: { quoteId: v.string() },
      annotations: remove,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.quotes.remove, {
          owner: user.userId,
          ...args,
        })
        return 'Deleted'
      },
    }),

    stoic_challenge: tool({
      description:
        "Today's Stoic challenge (from William B. Irvine's The Stoic Challenge), chosen at random the first time it is asked for, " +
        'with its status, the evening review (an A–F grade and a setback journal), the last 14 days, the streak, the average grade ' +
        'and the morning and evening push times.',
      annotations: edit,
      scope: 'todo:read',
      handler: async (ctx, _args, user) => {
        await ctx.runMutation(internal.agent.stoic.start, { owner: user.userId })
        return ctx.runQuery(internal.agent.stoic.overview, { owner: user.userId })
      },
    }),
    stoic_library: tool({
      description:
        'Every Stoic challenge the daily draw picks from, with its ID, lesson group, kind (Do, Watch for, Reflect) and difficulty. ' +
        "stoic_challenge's settings.disabled lists the ones switched off.",
      annotations: read,
      scope: 'todo:read',
      handler: async (ctx) => ctx.runQuery(internal.agent.stoic.library, {}),
    }),
    set_stoic_status: tool({
      description:
        "Mark a day's Stoic challenge done, skipped or pending again. date is YYYY-MM-DD, today if left out.",
      args: {
        status: v.union(v.literal('pending'), v.literal('done'), v.literal('skipped')),
        date: v.optional(v.string()),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.stoic.setStatus, { owner: user.userId, ...args })
        return 'Saved'
      },
    }),
    reroll_stoic: tool({
      description:
        "Swap today's Stoic challenge for another, once a day and only while it is pending. Only when the user asks.",
      annotations: add,
      scope: 'todo:write',
      handler: async (ctx, _args, user) => {
        await ctx.runMutation(internal.agent.stoic.reroll, { owner: user.userId })
        return ctx.runQuery(internal.agent.stoic.overview, { owner: user.userId })
      },
    }),
    review_stoic_day: tool({
      description:
        "The evening review of a day (YYYY-MM-DD, today if left out): an A–F grade for how calmly and cleverly its setbacks were met, " +
        'and the setback journal (what went wrong and how it was handled). Only what you send changes; an empty journal clears it.',
      args: {
        date: v.optional(v.string()),
        grade: v.optional(
          v.union(v.literal('A'), v.literal('B'), v.literal('C'), v.literal('D'), v.literal('F')),
        ),
        journal: v.optional(v.string()),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.stoic.review, { owner: user.userId, ...args })
        return 'Saved'
      },
    }),
    set_stoic_settings: tool({
      description:
        "Change when the Stoic challenge is pushed (morning) and the review nudged (evening), both HH:mm on the user's clock, " +
        'and switch challenges in or out of the draw by ID (from stoic_library).',
      args: {
        morning: v.optional(v.string()),
        evening: v.optional(v.string()),
        enable: v.optional(v.array(v.string())),
        disable: v.optional(v.array(v.string())),
      },
      annotations: edit,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runMutation(internal.agent.stoic.settings, { owner: user.userId, ...args })
        return 'Saved'
      },
    }),

    note_calendar: tool({
      description:
        'Brainstorming tasks in the linked Notes app due from one day to another (YYYY-MM-DD), read live.',
      args: { from: v.string(), to: v.string() },
      annotations: { ...read, openWorldHint: true },
      scope: 'todo:read',
      handler: async (ctx, args, user) =>
        ctx.runAction(internal.agent.actions.noteCalendar, {
          owner: user.userId,
          ...args,
        }),
    }),
    transfer_note_task: tool({
      description:
        "Move a brainstorming task from Notes into To-do, in its note's list or the inbox, and mark it transferred there.",
      args: { noteId: v.string(), entryId: v.string() },
      annotations: linked,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runAction(internal.agent.actions.transferNoteTask, {
          owner: user.userId,
          ...args,
        })
        return 'Transferred'
      },
    }),
    complete_note_task: tool({
      description:
        'Tick a brainstorming task off in its note in Notes, or reopen it.',
      args: { noteId: v.string(), entryId: v.string(), completed: v.boolean() },
      annotations: linked,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runAction(internal.agent.actions.completeNoteTask, {
          owner: user.userId,
          ...args,
        })
        return 'Saved'
      },
    }),
    reschedule_note_task: tool({
      description:
        'Move a brainstorming task in Notes to another day (YYYY-MM-DD, time HH:mm or empty), or off the calendar with an empty day.',
      args: {
        noteId: v.string(),
        entryId: v.string(),
        dueDate: v.string(),
        dueTime: v.string(),
      },
      annotations: linked,
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runAction(internal.agent.actions.rescheduleNoteTask, {
          owner: user.userId,
          ...args,
        })
        return 'Saved'
      },
    }),
    mark_bill_paid: tool({
      description:
        'Record a bill or loan repayment from the linked Money app as paid, by its id and dueDate from linked_apps.',
      args: { billId: v.string(), dueDate: v.string() },
      annotations: { ...linked, idempotentHint: false },
      scope: 'todo:write',
      handler: async (ctx, args, user) => {
        await ctx.runAction(internal.agent.actions.markBillPaid, {
          owner: user.userId,
          ...args,
        })
        return 'Marked paid'
      },
    }),
  },
})

export const {
  getAuthRequest,
  findAuthRequest,
  authorize,
  listConnections,
  revokeConnection,
  createApiKey,
} = mcp.api({
  getUserId: async (ctx) => (await ctx.auth.getUserIdentity())?.subject ?? null,
})
export const { createApiKeyForUser } = mcp.internalApi()
