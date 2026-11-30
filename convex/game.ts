import { ConvexError, v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server"
import { apply, createGame, startRematch } from "../shared/rules/apply"
import {
  isRecord,
  readDeadline,
  readPaused,
  readPlayers,
  readStatus,
  type GameBlob,
  type Player,
} from "../shared/rules/read"

const codeResult = v.object({ code: v.string() })

export const getByCode = query({
  args: { code: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      code: v.string(),
      game: v.any(),
      updatedAt: v.number(),
      serverNow: v.number(),
    }),
  ),
  handler: async (ctx, { code }) => {
    const room = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique()
    if (!room) return null
    return { code: room.code, game: room.game, updatedAt: room.updatedAt, serverNow: Date.now() }
  },
})

export const clock = mutation({
  args: {},
  returns: v.number(),
  handler: async () => Date.now(),
})

export const create = mutation({
  args: { playerId: v.string(), name: v.string() },
  returns: codeResult,
  handler: async (ctx, { playerId, name }) => {
    const now = Date.now()
    const code = await uniqueCode(ctx)
    const players: Player[] = [{ playerId, name: cleanName(name), seat: "X", lastSeenAt: now }]
    await ctx.db.insert("rooms", {
      code,
      createdAt: now,
      updatedAt: now,
      game: createGame({ players, rules: { boardSize: 3 } }),
    })
    return { code }
  },
})

export const join = mutation({
  args: { code: v.string(), playerId: v.string(), name: v.string() },
  returns: codeResult,
  handler: async (ctx, args) => {
    const room = await roomByCode(ctx, args.code)
    const result = apply(asBlob(room.game), { type: "join", playerId: args.playerId, name: cleanName(args.name) }, Date.now())
    if (result.error) throw new ConvexError(result.error)
    await ctx.db.patch(room._id, { game: result.game, updatedAt: Date.now() })
    return { code: room.code }
  },
})

export const start = mutation({
  args: { code: v.string(), playerId: v.string() },
  returns: codeResult,
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const result = apply(asBlob(room.game), { type: "start", playerId }, Date.now())
    if (result.error) throw new ConvexError(result.error)
    await saveGame(ctx, room, result.game)
    return { code }
  },
})

export const place = mutation({
  args: { code: v.string(), playerId: v.string(), x: v.number(), y: v.number() },
  returns: codeResult,
  handler: async (ctx, { code, playerId, x, y }) => {
    const room = await roomByCode(ctx, code)
    const result = apply(asBlob(room.game), { type: "place", x, y, playerId }, Date.now())
    if (result.error) throw new ConvexError(result.error)
    await saveGame(ctx, room, result.game)
    return { code }
  },
})

export const forfeit = mutation({
  args: { code: v.string(), playerId: v.string() },
  returns: codeResult,
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const result = apply(asBlob(room.game), { type: "forfeit", playerId }, Date.now())
    if (result.error) throw new ConvexError(result.error)
    await saveGame(ctx, room, result.game)
    return { code }
  },
})

export const timeout = mutation({
  args: { code: v.string(), playerId: v.string() },
  returns: codeResult,
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const result = apply(asBlob(room.game), { type: "timeout", playerId }, Date.now())
    if (result.error) throw new ConvexError(result.error)
    await saveGame(ctx, room, result.game)
    return { code }
  },
})

export const expireTurn = internalMutation({
  args: { roomId: v.id("rooms"), deadline: v.number() },
  returns: v.null(),
  handler: async (ctx, { roomId, deadline }) => {
    const room = await ctx.db.get(roomId)
    if (!room) return null
    const game = asBlob(room.game)
    if (readStatus(game) !== "active" || readDeadline(game) !== deadline) return null
    const actor = readPlayers(game)[0]
    if (!actor) return null
    const result = apply(game, { type: "timeout", playerId: actor.playerId }, Date.now())
    if (result.error) return null
    await saveGame(ctx, room, result.game, room.timeoutJobId)
    return null
  },
})

export const leave = mutation({
  args: { code: v.string(), playerId: v.string() },
  returns: codeResult,
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const result = apply(asBlob(room.game), { type: "leave", playerId }, Date.now())
    if (result.error) throw new ConvexError(result.error)
    await saveGame(ctx, room, result.game)
    return { code }
  },
})

export const heartbeat = mutation({
  args: { code: v.string(), playerId: v.string() },
  returns: codeResult,
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const before = asBlob(room.game)
    const result = apply(before, { type: "heartbeat", playerId }, Date.now())
    if (result.error) return { code }
    if (readPaused(before) !== readPaused(result.game) || readDeadline(before) !== readDeadline(result.game)) {
      await saveGame(ctx, room, result.game)
    } else {
      await ctx.db.patch(room._id, { game: result.game, updatedAt: room.updatedAt })
    }
    return { code }
  },
})

export const resume = mutation({
  args: { code: v.string(), playerId: v.string() },
  returns: codeResult,
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const result = apply(asBlob(room.game), { type: "resume", playerId }, Date.now())
    if (result.error) throw new ConvexError(result.error)
    await saveGame(ctx, room, result.game)
    return { code }
  },
})

export const rematch = mutation({
  args: { code: v.string(), playerId: v.string() },
  returns: codeResult,
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const before = asBlob(room.game)
    const now = Date.now()
    const result = apply(before, { type: "ready", playerId }, now)
    if (result.error) throw new ConvexError(result.error)
    await saveGame(ctx, room, result.game)
    const endsAt = result.game.countdownEndsAt
    if (typeof endsAt === "number" && before.countdownEndsAt !== endsAt) {
      await ctx.scheduler.runAt(endsAt, internal.game.beginRematch, { roomId: room._id, endsAt })
    }
    return { code }
  },
})

export const beginRound = mutation({
  args: { code: v.string(), playerId: v.string() },
  returns: codeResult,
  handler: async (ctx, { code, playerId }) => {
    const room = await roomByCode(ctx, code)
    const game = asBlob(room.game)
    if (!readPlayers(game).some((player) => player.playerId === playerId)) {
      throw new ConvexError("You're not in this match")
    }
    const result = startRematch(game, Date.now())
    if (result.error) return { code }
    await saveGame(ctx, room, result.game)
    return { code }
  },
})

export const beginRematch = internalMutation({
  args: { roomId: v.id("rooms"), endsAt: v.number() },
  returns: v.null(),
  handler: async (ctx, { roomId, endsAt }) => {
    const room = await ctx.db.get(roomId)
    if (!room) return null
    const game = asBlob(room.game)
    if (game.countdownEndsAt !== endsAt) return null
    const result = startRematch(game, Date.now())
    if (result.error === "There's still time") {
      await ctx.scheduler.runAt(endsAt, internal.game.beginRematch, { roomId, endsAt })
      return null
    }
    if (result.error) return null
    await saveGame(ctx, room, result.game)
    return null
  },
})

export const pruneLobbies = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000
    const stale = await ctx.db
      .query("rooms")
      .withIndex("by_updated", (q) => q.lt("updatedAt", cutoff))
      .take(50)
    for (const room of stale) {
      if (readStatus(asBlob(room.game)) === "lobby") await ctx.db.delete(room._id)
    }
    return null
  },
})

async function saveGame(
  ctx: MutationCtx,
  room: Doc<"rooms">,
  game: GameBlob,
  keepJobId?: Id<"_scheduled_functions">,
) {
  if (room.timeoutJobId !== keepJobId) await cancelTurn(ctx, room.timeoutJobId)
  const deadline = readDeadline(game)
  let timeoutJobId: Id<"_scheduled_functions"> | undefined
  if (deadline !== null && readStatus(game) === "active") {
    timeoutJobId = await ctx.scheduler.runAt(deadline, internal.game.expireTurn, {
      roomId: room._id,
      deadline,
    })
  }
  await ctx.db.patch(room._id, {
    game,
    updatedAt: Date.now(),
    ...(timeoutJobId ? { timeoutJobId } : {}),
  })
}

async function cancelTurn(ctx: MutationCtx, jobId: Id<"_scheduled_functions"> | undefined) {
  if (!jobId) return
  try {
    await ctx.scheduler.cancel(jobId)
  } catch {
    // The previous turn's job already ran or was canceled.
  }
}

async function uniqueCode(ctx: MutationCtx) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = String(Math.floor(100000 + Math.random() * 900000))
    const existing = await ctx.db
      .query("rooms")
      .withIndex("by_code", (q) => q.eq("code", code))
      .unique()
    if (!existing) return code
  }
  throw new ConvexError("Couldn't open a room. Try again.")
}

async function roomByCode(ctx: MutationCtx, code: string) {
  const room = await ctx.db
    .query("rooms")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique()
  if (!room) throw new ConvexError("That room doesn't exist")
  return room
}

function cleanName(name: string) {
  const trimmed = name.trim().slice(0, 16)
  return trimmed || "Player"
}

function asBlob(value: unknown): GameBlob {
  return isRecord(value) ? value : {}
}
