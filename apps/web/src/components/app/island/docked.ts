import { createContext, useContext } from 'react'

/** True while a page shows in the island's side panel rather than expanded. */
export const DockedContext = createContext(false)

export const useDocked = () => useContext(DockedContext)
