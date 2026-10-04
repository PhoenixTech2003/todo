import { randomUUID } from 'expo-crypto'

/** Hermes has no crypto.randomUUID, so local IDs come from expo-crypto. */
export const newId = () => randomUUID()
