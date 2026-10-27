type TokenResult = {
  data: { token: string } | null
  error: { status: number } | null
}
type TokenClient = {
  convex: {
    token: (options: {
      fetchOptions: { throw: false }
    }) => Promise<TokenResult>
  }
}

/**
 * Convex gives up on auth for good when a token fetch comes back empty, and a
 * dropped connection does exactly that, so coming back online read as signed
 * out. This keeps asking through network and server errors, and only answers
 * empty when the auth server says the session is gone.
 */
export function waitOutOffline<T extends object>(authClient: T): T {
  const client = authClient as T & TokenClient
  async function token(options: {
    fetchOptions: { throw: false }
  }): Promise<TokenResult> {
    for (let delay = 1000; ; delay = Math.min(delay * 2, 30_000)) {
      try {
        const result = await client.convex.token(options)
        if (!result.error || result.error.status < 500) return result
      } catch {
        // Offline: try again shortly.
      }
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
  return new Proxy(authClient, {
    get: (target, key) =>
      key === 'convex'
        ? { ...client.convex, token }
        : Reflect.get(target, key),
  })
}
