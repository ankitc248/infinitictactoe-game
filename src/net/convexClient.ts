import { ConvexClient } from "convex/browser"
import { makeFunctionReference } from "convex/server"

export function convexUrl() {
  return (import.meta.env.VITE_CONVEX_URL ?? "").trim()
}

const refs = {
  getByCode: makeFunctionReference<"query">("game:getByCode"),
  create: makeFunctionReference<"mutation">("game:create"),
  join: makeFunctionReference<"mutation">("game:join"),
  start: makeFunctionReference<"mutation">("game:start"),
  place: makeFunctionReference<"mutation">("game:place"),
  forfeit: makeFunctionReference<"mutation">("game:forfeit"),
  timeout: makeFunctionReference<"mutation">("game:timeout"),
  heartbeat: makeFunctionReference<"mutation">("game:heartbeat"),
  rematch: makeFunctionReference<"mutation">("game:rematch"),
  beginRound: makeFunctionReference<"mutation">("game:beginRound"),
  resume: makeFunctionReference<"mutation">("game:resume"),
  leave: makeFunctionReference<"mutation">("game:leave"),
  clock: makeFunctionReference<"mutation">("game:clock"),
}

let client: ConvexClient | null = null

export function getClient() {
  const url = convexUrl()
  if (!url) return null
  if (!client) client = new ConvexClient(url)
  return client
}

export const roomApi = refs

export type RoomSnapshot = {
  code: string
  game: Record<string, unknown>
  updatedAt: number
  serverNow?: number
} | null
