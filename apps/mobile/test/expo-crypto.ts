// Node stand-in for expo-crypto in unit tests.
export const randomUUID = () => globalThis.crypto.randomUUID()
