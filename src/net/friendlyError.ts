const KNOWN: Record<string, string> = {
  "Waiting for the other player": "Player has not joined yet",
  "Room is full": "This room is full",
  "Room not found": "That room doesn't exist",
  "This room is no longer open": "This room has already started",
  "Match already started": "This match already started",
  "You are not in this match": "You're not in this match",
  "Not your turn": "It's not your turn",
  "Match is not active": "This match isn't active",
  "The match is still going": "This match is still going",
  "Could not open a room. Try again.": "Couldn't open a room. Try again.",
}

export function friendlyError(err: unknown, fallback: string) {
  const extracted = extract(read(err))
  if (!extracted) return fallback
  const known = KNOWN[extracted]
  if (known) return known
  if (extracted.includes("[CONVEX") || extracted.includes("Request ID") || extracted.includes("at handler")) return fallback
  return extracted
}

function read(err: unknown) {
  if (typeof err === "string") return err
  if (!err || typeof err !== "object") return ""
  const data = "data" in err ? err.data : undefined
  if (typeof data === "string") return data
  if (data && typeof data === "object" && "message" in data && typeof data.message === "string") return data.message
  if ("message" in err && typeof err.message === "string") return err.message
  return ""
}

function extract(raw: string) {
  const match = raw.match(/Uncaught (?:ConvexError|Error):\s*(.+?)\s+at handler\b/)
  return (match?.[1] ?? raw).trim()
}
