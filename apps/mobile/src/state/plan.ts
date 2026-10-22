import { observable } from '@legendapp/state'

/**
 * Lists chosen for brainstorming notes that had none, while a draft is being
 * accepted. Shared by the plan screen and the list picker sheet.
 */
export const planLists$ = observable<Record<string, string>>({})

/**
 * The todo the create sheet just made for a plan slot, for the slot picker
 * underneath it to put in the slot once it syncs.
 */
export const planCreated$ = observable<string | undefined>(undefined)
