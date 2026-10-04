/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as habits_xp from "../habits/xp.js";
import type * as http from "../http.js";
import type * as notifications_mutation from "../notifications/mutation.js";
import type * as notifications_push from "../notifications/push.js";
import type * as notifications_queries from "../notifications/queries.js";
import type * as notifications_reminderTimes from "../notifications/reminderTimes.js";
import type * as notifications_reminders from "../notifications/reminders.js";
import type * as sync_model from "../sync/model.js";
import type * as sync_mutations from "../sync/mutations.js";
import type * as sync_queries from "../sync/queries.js";
import type * as sync_validators from "../sync/validators.js";
import type * as todos_due from "../todos/due.js";
import type * as todos_mutations from "../todos/mutations.js";
import type * as todos_recurrence from "../todos/recurrence.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  "habits/xp": typeof habits_xp;
  http: typeof http;
  "notifications/mutation": typeof notifications_mutation;
  "notifications/push": typeof notifications_push;
  "notifications/queries": typeof notifications_queries;
  "notifications/reminderTimes": typeof notifications_reminderTimes;
  "notifications/reminders": typeof notifications_reminders;
  "sync/model": typeof sync_model;
  "sync/mutations": typeof sync_mutations;
  "sync/queries": typeof sync_queries;
  "sync/validators": typeof sync_validators;
  "todos/due": typeof todos_due;
  "todos/mutations": typeof todos_mutations;
  "todos/recurrence": typeof todos_recurrence;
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
};
