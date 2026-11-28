/** Offset that makes Date.now() + skew match the server clock. */
export function clockSkew(sentAt: number, serverNow: number, receivedAt: number) {
  return serverNow - (sentAt + receivedAt) / 2
}

/** Whole seconds left on a shared deadline. Stays at 0 until the server moves the turn. */
export function secondsLeft(deadline: number, now: number, limitMs: number) {
  const left = Math.ceil((deadline - now) / 1000)
  if (left <= 0) return 0
  return Math.min(limitMs / 1000, left)
}
