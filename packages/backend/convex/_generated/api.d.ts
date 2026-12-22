/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agent_actions from "../agent/actions.js";
import type * as agent_focus from "../agent/focus.js";
import type * as agent_model from "../agent/model.js";
import type * as agent_mutations from "../agent/mutations.js";
import type * as agent_queries from "../agent/queries.js";
import type * as agent_quotes from "../agent/quotes.js";
import type * as agent_stoic from "../agent/stoic.js";
import type * as auth from "../auth.js";
import type * as crons from "../crons.js";
import type * as descriptions_model from "../descriptions/model.js";
import type * as descriptions_mutations from "../descriptions/mutations.js";
import type * as descriptions_queries from "../descriptions/queries.js";
import type * as habits_slips from "../habits/slips.js";
import type * as habits_xp from "../habits/xp.js";
import type * as http from "../http.js";
import type * as mcp from "../mcp.js";
import type * as money_actions from "../money/actions.js";
import type * as money_http from "../money/http.js";
import type * as money_model from "../money/model.js";
import type * as money_mutations from "../money/mutations.js";
import type * as money_queries from "../money/queries.js";
import type * as money_validators from "../money/validators.js";
import type * as notes_actions from "../notes/actions.js";
import type * as notes_calendar from "../notes/calendar.js";
import type * as notes_http from "../notes/http.js";
import type * as notes_ids from "../notes/ids.js";
import type * as notes_lists from "../notes/lists.js";
import type * as notes_model from "../notes/model.js";
import type * as notes_mutations from "../notes/mutations.js";
import type * as notes_queries from "../notes/queries.js";
import type * as notes_validators from "../notes/validators.js";
import type * as notifications_mutation from "../notifications/mutation.js";
import type * as notifications_push from "../notifications/push.js";
import type * as notifications_reminderTimes from "../notifications/reminderTimes.js";
import type * as notifications_reminders from "../notifications/reminders.js";
import type * as planner_actions from "../planner/actions.js";
import type * as planner_edit from "../planner/edit.js";
import type * as planner_model from "../planner/model.js";
import type * as planner_mutations from "../planner/mutations.js";
import type * as planner_queries from "../planner/queries.js";
import type * as planner_rank from "../planner/rank.js";
import type * as planner_validators from "../planner/validators.js";
import type * as pomodoro_model from "../pomodoro/model.js";
import type * as pomodoro_mutations from "../pomodoro/mutations.js";
import type * as pomodoro_queries from "../pomodoro/queries.js";
import type * as pomodoro_stats from "../pomodoro/stats.js";
import type * as pomodoro_timer from "../pomodoro/timer.js";
import type * as pomodoro_validators from "../pomodoro/validators.js";
import type * as quotes_model from "../quotes/model.js";
import type * as quotes_mutations from "../quotes/mutations.js";
import type * as quotes_pick from "../quotes/pick.js";
import type * as quotes_queries from "../quotes/queries.js";
import type * as quotes_validators from "../quotes/validators.js";
import type * as releases_actions from "../releases/actions.js";
import type * as releases_http from "../releases/http.js";
import type * as releases_mutations from "../releases/mutations.js";
import type * as releases_queries from "../releases/queries.js";
import type * as releases_validators from "../releases/validators.js";
import type * as stoic_challenges from "../stoic/challenges.js";
import type * as stoic_model from "../stoic/model.js";
import type * as stoic_mutations from "../stoic/mutations.js";
import type * as stoic_queries from "../stoic/queries.js";
import type * as stoic_quotes from "../stoic/quotes.js";
import type * as stoic_validators from "../stoic/validators.js";
import type * as sync_changes from "../sync/changes.js";
import type * as sync_model from "../sync/model.js";
import type * as sync_mutations from "../sync/mutations.js";
import type * as sync_queries from "../sync/queries.js";
import type * as sync_replica from "../sync/replica.js";
import type * as sync_validators from "../sync/validators.js";
import type * as todos_due from "../todos/due.js";
import type * as todos_marks from "../todos/marks.js";
import type * as todos_mutations from "../todos/mutations.js";
import type * as todos_order from "../todos/order.js";
import type * as todos_recurrence from "../todos/recurrence.js";
import type * as todos_schedule from "../todos/schedule.js";
import type * as wrapped_cards from "../wrapped/cards.js";
import type * as wrapped_model from "../wrapped/model.js";
import type * as wrapped_music from "../wrapped/music.js";
import type * as wrapped_mutations from "../wrapped/mutations.js";
import type * as wrapped_period from "../wrapped/period.js";
import type * as wrapped_queries from "../wrapped/queries.js";
import type * as wrapped_stats from "../wrapped/stats.js";
import type * as wrapped_validators from "../wrapped/validators.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "agent/actions": typeof agent_actions;
  "agent/focus": typeof agent_focus;
  "agent/model": typeof agent_model;
  "agent/mutations": typeof agent_mutations;
  "agent/queries": typeof agent_queries;
  "agent/quotes": typeof agent_quotes;
  "agent/stoic": typeof agent_stoic;
  auth: typeof auth;
  crons: typeof crons;
  "descriptions/model": typeof descriptions_model;
  "descriptions/mutations": typeof descriptions_mutations;
  "descriptions/queries": typeof descriptions_queries;
  "habits/slips": typeof habits_slips;
  "habits/xp": typeof habits_xp;
  http: typeof http;
  mcp: typeof mcp;
  "money/actions": typeof money_actions;
  "money/http": typeof money_http;
  "money/model": typeof money_model;
  "money/mutations": typeof money_mutations;
  "money/queries": typeof money_queries;
  "money/validators": typeof money_validators;
  "notes/actions": typeof notes_actions;
  "notes/calendar": typeof notes_calendar;
  "notes/http": typeof notes_http;
  "notes/ids": typeof notes_ids;
  "notes/lists": typeof notes_lists;
  "notes/model": typeof notes_model;
  "notes/mutations": typeof notes_mutations;
  "notes/queries": typeof notes_queries;
  "notes/validators": typeof notes_validators;
  "notifications/mutation": typeof notifications_mutation;
  "notifications/push": typeof notifications_push;
  "notifications/reminderTimes": typeof notifications_reminderTimes;
  "notifications/reminders": typeof notifications_reminders;
  "planner/actions": typeof planner_actions;
  "planner/edit": typeof planner_edit;
  "planner/model": typeof planner_model;
  "planner/mutations": typeof planner_mutations;
  "planner/queries": typeof planner_queries;
  "planner/rank": typeof planner_rank;
  "planner/validators": typeof planner_validators;
  "pomodoro/model": typeof pomodoro_model;
  "pomodoro/mutations": typeof pomodoro_mutations;
  "pomodoro/queries": typeof pomodoro_queries;
  "pomodoro/stats": typeof pomodoro_stats;
  "pomodoro/timer": typeof pomodoro_timer;
  "pomodoro/validators": typeof pomodoro_validators;
  "quotes/model": typeof quotes_model;
  "quotes/mutations": typeof quotes_mutations;
  "quotes/pick": typeof quotes_pick;
  "quotes/queries": typeof quotes_queries;
  "quotes/validators": typeof quotes_validators;
  "releases/actions": typeof releases_actions;
  "releases/http": typeof releases_http;
  "releases/mutations": typeof releases_mutations;
  "releases/queries": typeof releases_queries;
  "releases/validators": typeof releases_validators;
  "stoic/challenges": typeof stoic_challenges;
  "stoic/model": typeof stoic_model;
  "stoic/mutations": typeof stoic_mutations;
  "stoic/queries": typeof stoic_queries;
  "stoic/quotes": typeof stoic_quotes;
  "stoic/validators": typeof stoic_validators;
  "sync/changes": typeof sync_changes;
  "sync/model": typeof sync_model;
  "sync/mutations": typeof sync_mutations;
  "sync/queries": typeof sync_queries;
  "sync/replica": typeof sync_replica;
  "sync/validators": typeof sync_validators;
  "todos/due": typeof todos_due;
  "todos/marks": typeof todos_marks;
  "todos/mutations": typeof todos_mutations;
  "todos/order": typeof todos_order;
  "todos/recurrence": typeof todos_recurrence;
  "todos/schedule": typeof todos_schedule;
  "wrapped/cards": typeof wrapped_cards;
  "wrapped/model": typeof wrapped_model;
  "wrapped/music": typeof wrapped_music;
  "wrapped/mutations": typeof wrapped_mutations;
  "wrapped/period": typeof wrapped_period;
  "wrapped/queries": typeof wrapped_queries;
  "wrapped/stats": typeof wrapped_stats;
  "wrapped/validators": typeof wrapped_validators;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("../betterAuth/_generated/component.js").ComponentApi<"betterAuth">;
  mcp: import("@convex-dev/mcp/_generated/component.js").ComponentApi<"mcp">;
};
