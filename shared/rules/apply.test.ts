import { describe, expect, it } from "vitest"
import { apply, createGame, freshMatch, TURN_LIMIT_MS, hasLine, winningCells } from "./apply"
import { readDeadline, readMarks, readRules, readStatus, readTurn, readWinner, type Mark } from "./read"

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
