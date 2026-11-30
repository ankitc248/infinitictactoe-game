import { describe, expect, it } from "vitest"
import { apply, freshMatch, type PlaceAction } from "../rules/apply"
import { readStatus, readTurn, readWinner, type Mark } from "../rules/read"
import { chooseSearchMove, legalCells } from "./search"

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

  it("blocks an immediate loss when it chooses to", () => {
    const game = threat()
    expect(cell(chooseSearchMove(game, "X", "easy", now, () => 0.99))).toEqual([2, 0])
    expect(cell(chooseSearchMove(game, "X", "hard", Date.now() + 2000, () => 0.99))).toEqual([2, 0])
  })

  it("misses a block often enough that the other player can win", () => {
    const game = threat()
    expect(cell(chooseSearchMove(game, "X", "easy", now, () => 0))).not.toEqual([2, 0])
    expect(cell(chooseSearchMove(game, "X", "hard", now, () => 0))).not.toEqual([2, 0])
    expect(winsFor("easy")).toBeGreaterThanOrEqual(8)
    expect(winsFor("hard")).toBeGreaterThanOrEqual(2)
  })
})

function threat() {
  return gameWith(
    [
      { x: -1, y: 0, symbol: "X", seq: 1, playerId: "x", placedAt: now },
      { x: 0, y: 0, symbol: "O", seq: 2, playerId: "o", placedAt: now },
      { x: 5, y: 5, symbol: "X", seq: 3, playerId: "x", placedAt: now },
      { x: 1, y: 0, symbol: "O", seq: 4, playerId: "o", placedAt: now },
    ],
    "X",
  )
}

function cell(move: { x: number; y: number }) {
  return [move.x, move.y]
}

function winsFor(strength: "easy" | "hard") {
  let wins = 0
  for (let seed = 1; seed <= 24; seed += 1) {
    let game = freshMatch(
      [
        { playerId: "x", name: "Xer", seat: "X", lastSeenAt: now },
        { playerId: "ai", name: "Local", seat: "O", lastSeenAt: now },
      ],
      { boardSize: 3 },
      now,
    )
    const random = mulberry32(seed)
    for (let ply = 0; ply < 24 && readStatus(game) === "active"; ply += 1) {
      const turn = readTurn(game)
      const playerId = turn === "X" ? "x" : "ai"
      const move =
        turn === "X"
          ? humanMove(game)
          : chooseSearchMove(game, "O", strength, Date.now() + 400, random)
      const placed = apply(game, { type: "place", x: move.x, y: move.y, playerId } satisfies PlaceAction, now)
      if (placed.error) break
      game = placed.game
    }
    if (readWinner(game) === "X") wins += 1
  }
  return wins
}

function humanMove(game: ReturnType<typeof gameWith>) {
  const cells = legalCells(game, "X")
  const winning = cells.find((candidate) => {
    const placed = apply(game, { type: "place", x: candidate.x, y: candidate.y, playerId: "x" }, now)
    return readWinner(placed.game) === "X"
  })
  if (winning) return winning
  const order = [
    [1, 1],
    [0, 0],
    [2, 2],
    [0, 2],
    [2, 0],
    [1, 0],
    [0, 1],
    [1, 2],
    [2, 1],
  ]
  for (const [x, y] of order) {
    const found = cells.find((candidate) => candidate.x === x && candidate.y === y)
    if (found) return found
  }
  return cells[0]
}

function mulberry32(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}
