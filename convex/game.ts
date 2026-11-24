import { v } from "convex/values"
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server"
import { apply, createGame, freshMatch } from "../shared/rules/apply"
import { isRecord, readPlayers, readStatus, type Player } from "../shared/rules/read"

export const getByCode = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique()
    if (!room) return null
    return { code: room.code, game: room.game, updatedAt: room.updatedAt }
  },
})

export const create = mutation({
  args: { playerId: v.string(), name: v.string() },
  handler: async (ctx, { playerId, name }) => {
    const now = Date.now()
    const code = await uniqueCode(ctx)
    const players: Player[] = [{ playerId, name: cleanName(name), seat: "X", lastSeenAt: now }]
    await ctx.db.insert("rooms", {
      code,
      createdAt: now,
      updatedAt: now,
      game: createGame({ players }),
    })
    return { code }
  },
})

export const join = mutation({
  args: { code: v.string(), playerId: v.string(), name: v.string() },
  handler: async (ctx, args) => {
    const room = await roomByCode(ctx, args.code)
    const result = apply(asBlob(room.game), { type: "join", playerId: args.playerId, name: cleanName(args.name) }, Date.now())
    if (result.error) throw new Error(result.error)
    await ctx.db.patch(room._id, { game: result.game, updatedAt: Date.now() })
    return { code: room.code }
  },
})

export const start = mutation({
  args: { code: v.string(), playerId: v.string() },
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const result = apply(asBlob(room.game), { type: "start", playerId }, Date.now())
    if (result.error) throw new Error(result.error)
    await ctx.db.patch(room._id, { game: result.game, updatedAt: Date.now() })
    return { code }
  },
})

export const place = mutation({
  args: { code: v.string(), playerId: v.string(), x: v.number(), y: v.number() },
  handler: async (ctx, { code, playerId, x, y }) => {
    const room = await roomByCode(ctx, code)
    const result = apply(asBlob(room.game), { type: "place", x, y, playerId }, Date.now())
    if (result.error) throw new Error(result.error)
    await ctx.db.patch(room._id, { game: result.game, updatedAt: Date.now() })
    return { code }
  },
})

export const heartbeat = mutation({
  args: { code: v.string(), playerId: v.string() },
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const result = apply(asBlob(room.game), { type: "heartbeat", playerId }, Date.now())
    if (result.error) return { code }
    await ctx.db.patch(room._id, { game: result.game, updatedAt: room.updatedAt })
    return { code }
  },
})

export const rematch = mutation({
  args: { code: v.string(), playerId: v.string() },
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const game = asBlob(room.game)
    if (readStatus(game) !== "finished") throw new Error("The match is still going")
    const players = readPlayers(game)
    if (!players.some((player) => player.playerId === playerId)) throw new Error("You are not in this match")
    const now = Date.now()
    const swapped: Player[] = players.map((player) => ({
      ...player,
      seat: player.seat === "X" ? "O" : "X",
      lastSeenAt: now,
    }))
    const nextCode = await uniqueCode(ctx)
    const rules = isRecord(game.rules) ? game.rules : {}
    await ctx.db.insert("rooms", {
      code: nextCode,
      createdAt: now,
      updatedAt: now,
      game: freshMatch(swapped, rules),
    })
    return { code: nextCode }
  },
})

export const pruneLobbies = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000
    const stale = await ctx.db
      .query("rooms")
      .withIndex("by_updated", (q) => q.lt("updatedAt", cutoff))
      .take(50)
    for (const room of stale) {
      if (readStatus(asBlob(room.game)) === "lobby") await ctx.db.delete(room._id)
    }
  },
})

async function uniqueCode(ctx: MutationCtx) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = String(Math.floor(100000 + Math.random() * 900000))
    const existing = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique()
    if (!existing) return code
  }
  throw new Error("Could not open a room. Try again.")
}

async function roomByCode(ctx: MutationCtx, code: string) {
  const room = await ctx.db
    .query("rooms")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique()
  if (!room) throw new Error("Room not found")
  return room
}

function cleanName(name: string) {
  const trimmed = name.trim().slice(0, 16)
  return trimmed || "Player"
}

function asBlob(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}
