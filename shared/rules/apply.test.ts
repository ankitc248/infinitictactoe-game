import { describe, expect, it } from "vitest"
import { AWAY_MS, apply, COUNTDOWN_MS, createGame, freshMatch, startRematch, TURN_LIMIT_MS, hasLine, winningCells } from "./apply"
import { readCountdownEndsAt, readDeadline, readMarks, readPauseRemaining, readPaused, readPlayers, readRules, readStatus, readTurn, readWinner, type Mark } from "./read"

const now = 1_700_000_000_000

function match(marks: Mark[] = []) {
  const game = freshMatch([
    { playerId: "x", name: "Xer", seat: "X", lastSeenAt: now },
    { playerId: "o", name: "Ona", seat: "O", lastSeenAt: now },
  ])
  game.marks = marks
  return game
}

describe("apply", () => {
  it("wins on the third mark when nothing is removed", () => {
    const game = match([
      { x: 0, y: 0, symbol: "X", seq: 1, playerId: "x", placedAt: now },
      { x: 0, y: 1, symbol: "O", seq: 2, playerId: "o", placedAt: now },
      { x: 1, y: 0, symbol: "X", seq: 3, playerId: "x", placedAt: now },
      { x: 1, y: 1, symbol: "O", seq: 4, playerId: "o", placedAt: now },
    ])
    game.turn = "X"
    const result = apply(game, { type: "place", x: 2, y: 0, playerId: "x" }, now)
    expect(result.error).toBeUndefined()
    expect(readWinner(result.game)).toBe("X")
    expect(readStatus(result.game)).toBe("finished")
    expect(readMarks(result.game)).toHaveLength(5)
  })

  it("removes the oldest own mark before the fourth placement can win", () => {
    const game = match([
      { x: 0, y: 0, symbol: "X", seq: 1, playerId: "x", placedAt: now },
      { x: 5, y: 5, symbol: "O", seq: 2, playerId: "o", placedAt: now },
      { x: 2, y: 0, symbol: "X", seq: 3, playerId: "x", placedAt: now },
      { x: 5, y: 6, symbol: "O", seq: 4, playerId: "o", placedAt: now },
      { x: 9, y: 9, symbol: "X", seq: 5, playerId: "x", placedAt: now },
    ])
    game.turn = "O"
    const setup = apply(game, { type: "place", x: 8, y: 1, playerId: "o" }, now)
    expect(readTurn(setup.game)).toBe("X")
    const result = apply(setup.game, { type: "place", x: 1, y: 0, playerId: "x" }, now)
    const marks = readMarks(result.game).filter((mark) => mark.symbol === "X")
    expect(marks.map((mark) => [mark.x, mark.y])).toEqual([
      [2, 0],
      [9, 9],
      [1, 0],
    ])
    expect(readWinner(result.game)).toBeNull()
    expect(readStatus(result.game)).toBe("active")
  })

  it("wins when the three marks that remain are a line", () => {
    const game = match([
      { x: 9, y: 9, symbol: "X", seq: 1, playerId: "x", placedAt: now },
      { x: 4, y: 4, symbol: "O", seq: 2, playerId: "o", placedAt: now },
      { x: 0, y: 0, symbol: "X", seq: 3, playerId: "x", placedAt: now },
      { x: 4, y: 6, symbol: "O", seq: 4, playerId: "o", placedAt: now },
      { x: 2, y: 0, symbol: "X", seq: 5, playerId: "x", placedAt: now },
    ])
    const result = apply(game, { type: "place", x: 1, y: 0, playerId: "x" }, now)
    expect(readWinner(result.game)).toBe("X")
    expect(readMarks(result.game).filter((mark) => mark.symbol === "X").map((mark) => mark.x)).toEqual([0, 2, 1])
    expect(winningCells(readMarks(result.game), "X", 3)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ])
  })

  it("does not count a line with a gap", () => {
    const marks: Mark[] = [
      { x: 0, y: 0, symbol: "X", seq: 1, playerId: "x", placedAt: now },
      { x: 2, y: 2, symbol: "X", seq: 2, playerId: "x", placedAt: now },
      { x: 4, y: 4, symbol: "X", seq: 3, playerId: "x", placedAt: now },
    ]
    expect(hasLine(marks, "X", 3)).toBe(false)
  })

  it("allows placing on the cell just freed", () => {
    const game = match([
      { x: 0, y: 0, symbol: "X", seq: 1, playerId: "x", placedAt: now },
      { x: 3, y: 3, symbol: "O", seq: 2, playerId: "o", placedAt: now },
      { x: 1, y: 0, symbol: "X", seq: 3, playerId: "x", placedAt: now },
      { x: 3, y: 4, symbol: "O", seq: 4, playerId: "o", placedAt: now },
      { x: 1, y: 1, symbol: "X", seq: 5, playerId: "x", placedAt: now },
    ])
    const result = apply(game, { type: "place", x: 0, y: 0, playerId: "x" }, now)
    expect(result.error).toBeUndefined()
    const mine = readMarks(result.game).filter((mark) => mark.symbol === "X")
    expect(mine.some((mark) => mark.x === 0 && mark.y === 0 && mark.seq === 6)).toBe(true)
  })

  it("rejects a cell held by the opponent and keeps the oldest mark", () => {
    const game = match([
      { x: 0, y: 0, symbol: "X", seq: 1, playerId: "x", placedAt: now },
      { x: 2, y: 2, symbol: "O", seq: 2, playerId: "o", placedAt: now },
      { x: 1, y: 0, symbol: "X", seq: 3, playerId: "x", placedAt: now },
      { x: 2, y: 3, symbol: "O", seq: 4, playerId: "o", placedAt: now },
      { x: 1, y: 1, symbol: "X", seq: 5, playerId: "x", placedAt: now },
    ])
    const result = apply(game, { type: "place", x: 2, y: 2, playerId: "x" }, now)
    expect(result.error).toBe("That cell is taken")
    expect(readMarks(result.game).some((mark) => mark.seq === 1)).toBe(true)
    expect(readTurn(result.game)).toBe("X")
  })

  it("only lets the mover win", () => {
    const game = match([
      { x: 0, y: 0, symbol: "O", seq: 1, playerId: "o", placedAt: now },
      { x: 0, y: 1, symbol: "O", seq: 2, playerId: "o", placedAt: now },
      { x: 0, y: 2, symbol: "O", seq: 3, playerId: "o", placedAt: now },
    ])
    const result = apply(game, { type: "place", x: 4, y: 4, playerId: "x" }, now)
    expect(readWinner(result.game)).toBeNull()
    expect(readStatus(result.game)).toBe("active")
    expect(readTurn(result.game)).toBe("O")
  })

  it("keeps unknown blob keys and uses default rules when they are missing", () => {
    const game = freshMatch([
      { playerId: "x", name: "Xer", seat: "X", lastSeenAt: now },
      { playerId: "o", name: "Ona", seat: "O", lastSeenAt: now },
    ])
    delete game.rules
    game.note = "keep me"
    const result = apply(game, { type: "place", x: 0, y: 0, playerId: "x" }, now)
    expect(result.game.note).toBe("keep me")
    expect(readRules(result.game)).toEqual({
      winLength: 3,
      maxMarksPerPlayer: 3,
      refresh: "oldest-own",
      boardSize: null,
    })
  })

  it("rejects a mark outside a 3 by 3 board", () => {
    const game = freshMatch(
      [
        { playerId: "x", name: "Xer", seat: "X", lastSeenAt: now },
        { playerId: "o", name: "Ona", seat: "O", lastSeenAt: now },
      ],
      { boardSize: 3 },
    )
    const result = apply(game, { type: "place", x: 3, y: 0, playerId: "x" }, now)
    expect(result.error).toBe("That cell is off the board")
    expect(readMarks(result.game)).toHaveLength(0)
  })

  it("gives the match to the other player on forfeit", () => {
    const game = match()
    const result = apply(game, { type: "forfeit", playerId: "x" }, now)
    expect(result.error).toBeUndefined()
    expect(readWinner(result.game)).toBe("O")
    expect(readStatus(result.game)).toBe("finished")
    expect(result.game.endReason).toBe("forfeit")
    expect(result.game.forfeitSeat).toBe("X")
    const paused = apply(game, { type: "leave", playerId: "o" }, now).game
    expect(apply(paused, { type: "forfeit", playerId: "x" }, now).error).toBe("Match is paused")
  })

  it("opens a lobby, seats the guest, and starts", () => {
    let game = createGame({
      players: [{ playerId: "x", name: "Xer", seat: "X", lastSeenAt: now }],
    })
    game = apply(game, { type: "join", playerId: "o", name: "Ona" }, now).game
    expect(apply(game, { type: "join", playerId: "z", name: "Zap" }, now).error).toBe("This room is full")
    const alone = createGame({
      players: [{ playerId: "x", name: "Xer", seat: "X", lastSeenAt: now }],
    })
    expect(apply(alone, { type: "start", playerId: "x" }, now).error).toBe("Player has not joined yet")
    const started = apply(game, { type: "start", playerId: "x" }, now)
    expect(readStatus(started.game)).toBe("active")
    expect(readDeadline(started.game)).toBe(now + TURN_LIMIT_MS)
    const back = apply(started.game, { type: "join", playerId: "o", name: "Ona" }, now + 1000)
    expect(back.error).toBeUndefined()
    expect(readPlayers(back.game).find((player) => player.playerId === "o")?.lastSeenAt).toBe(now + 1000)
    expect(apply(started.game, { type: "join", playerId: "z", name: "Zap" }, now + 1000).error).toBe(
      "This room has already started",
    )
    const returned = apply(started.game, { type: "join", playerId: "z", name: "Zap" }, now + 45_001)
    expect(returned.error).toBeUndefined()
    expect(readPlayers(returned.game).map((player) => player.playerId)).toEqual(["z", "o"])
  })

  it("pauses the clock when a player is away and resumes when they return", () => {
    const game = freshMatch(
      [
        { playerId: "x", name: "Xer", seat: "X", lastSeenAt: now },
        { playerId: "o", name: "Ona", seat: "O", lastSeenAt: now },
      ],
      undefined,
      now,
    )
    game.players = [
      { playerId: "x", name: "Xer", seat: "X", lastSeenAt: now },
      { playerId: "o", name: "Ona", seat: "O", lastSeenAt: now - AWAY_MS },
    ]
    const held = apply(game, { type: "heartbeat", playerId: "x" }, now + 1000)
    const remaining = TURN_LIMIT_MS - 1000
    expect(readPaused(held.game)).toBe(true)
    expect(readDeadline(held.game)).toBeNull()
    expect(readPauseRemaining(held.game)).toBe(remaining)
    expect(apply(held.game, { type: "place", x: 0, y: 0, playerId: "x" }, now + 1001).error).toBe("Match is paused")
    expect(apply(held.game, { type: "timeout", playerId: "x" }, now + 1001).error).toBe("Match is paused")
    const back = apply(held.game, { type: "heartbeat", playerId: "o" }, now + 2000)
    expect(readPaused(back.game)).toBe(true)
    const resumed = apply(back.game, { type: "resume", playerId: "o" }, now + 2000)
    expect(resumed.error).toBeUndefined()
    expect(readPaused(resumed.game)).toBe(false)
    expect(readDeadline(resumed.game)).toBe(now + 2000 + remaining)
  })

  it("pauses as soon as a player leaves", () => {
    const game = freshMatch(
      [
        { playerId: "x", name: "Xer", seat: "X", lastSeenAt: now },
        { playerId: "o", name: "Ona", seat: "O", lastSeenAt: now },
      ],
      undefined,
      now,
    )
    const left = apply(game, { type: "leave", playerId: "o" }, now + 1000)
    expect(readPaused(left.game)).toBe(true)
    expect(left.game.pauseReason).toBe("left")
    expect(readPlayers(left.game).find((player) => player.playerId === "o")?.lastSeenAt).toBe(0)
    const returned = apply(left.game, { type: "join", playerId: "o", name: "Ona" }, now + 4000)
    expect(readPaused(returned.game)).toBe(true)
    const resumed = apply(returned.game, { type: "resume", playerId: "x" }, now + 4000)
    expect(readPaused(resumed.game)).toBe(false)
    expect(readDeadline(resumed.game)).toBe(now + 4000 + (TURN_LIMIT_MS - 1000))
  })

  it("starts the next round only after both players are ready", () => {
    const finished = apply(match(), { type: "forfeit", playerId: "x" }, now).game
    const one = apply(finished, { type: "ready", playerId: "o" }, now + 10)
    expect(one.error).toBeUndefined()
    expect(readCountdownEndsAt(one.game)).toBeNull()
    expect(readStatus(one.game)).toBe("finished")
    const both = apply(one.game, { type: "ready", playerId: "x" }, now + 20)
    expect(readCountdownEndsAt(both.game)).toBe(now + 20 + COUNTDOWN_MS)
    expect(startRematch(both.game, now + 20).error).toBe("There's still time")
    const next = startRematch(both.game, now + 20 + COUNTDOWN_MS)
    expect(next.error).toBeUndefined()
    expect(readStatus(next.game)).toBe("active")
    expect(readWinner(next.game)).toBeNull()
    expect(readPlayers(next.game).find((player) => player.playerId === "x")?.seat).toBe("O")
  })

  it("skips the turn when the 5 second clock runs out", () => {
    const game = freshMatch(
      [
        { playerId: "x", name: "Xer", seat: "X", lastSeenAt: now },
        { playerId: "o", name: "Ona", seat: "O", lastSeenAt: now },
      ],
      undefined,
      now,
    )
    expect(apply(game, { type: "timeout", playerId: "o" }, now + TURN_LIMIT_MS - 301).error).toBe("There's still time")
    const skipped = apply(game, { type: "timeout", playerId: "o" }, now + TURN_LIMIT_MS)
    expect(skipped.error).toBeUndefined()
    expect(readWinner(skipped.game)).toBeNull()
    expect(readStatus(skipped.game)).toBe("active")
    expect(readTurn(skipped.game)).toBe("O")
    expect(readDeadline(skipped.game)).toBe(now + TURN_LIMIT_MS * 2)
  })
})
