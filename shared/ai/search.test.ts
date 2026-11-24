import { describe, expect, it } from "vitest"
import { apply, freshMatch } from "../rules/apply"
import { readWinner, type Mark } from "../rules/read"
import { chooseSearchMove } from "./search"

const now = 1_700_000_000_000

function gameWith(marks: Mark[], turn: "X" | "O" = "X") {
  const game = freshMatch([
    { playerId: "x", name: "Xer", seat: "X", lastSeenAt: now },
    { playerId: "o", name: "Ona", seat: "O", lastSeenAt: now },
  ])
  game.marks = marks
  game.turn = turn
  return game
}

describe("search", () => {
  it("takes an immediate win", () => {
    const game = gameWith([
      { x: 0, y: 0, symbol: "X", seq: 1, playerId: "x", placedAt: now },
      { x: 0, y: 1, symbol: "O", seq: 2, playerId: "o", placedAt: now },
      { x: 1, y: 0, symbol: "X", seq: 3, playerId: "x", placedAt: now },
      { x: 1, y: 1, symbol: "O", seq: 4, playerId: "o", placedAt: now },
    ])
    const move = chooseSearchMove(game, "X", "easy")
    const result = apply(game, { type: "place", x: move.x, y: move.y, playerId: "x" }, now)
    expect(readWinner(result.game)).toBe("X")
  })

  it("blocks an immediate loss", () => {
    const game = gameWith(
      [
        { x: -1, y: 0, symbol: "X", seq: 1, playerId: "x", placedAt: now },
        { x: 0, y: 0, symbol: "O", seq: 2, playerId: "o", placedAt: now },
        { x: 5, y: 5, symbol: "X", seq: 3, playerId: "x", placedAt: now },
        { x: 1, y: 0, symbol: "O", seq: 4, playerId: "o", placedAt: now },
      ],
      "X",
    )
    const move = chooseSearchMove(game, "X", "easy")
    expect([move.x, move.y]).toEqual([2, 0])
  })
})
