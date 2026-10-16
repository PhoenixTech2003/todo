import { observable } from '@legendapp/state'

/**
 * Lists chosen for brainstorming notes that had none, while a draft is being
 * accepted. Shared by the plan screen and the list picker sheet.
 */
export const planLists$ = observable<Record<string, string>>({})
