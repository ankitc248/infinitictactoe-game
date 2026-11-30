import { apply, type PlaceAction } from "../rules/apply"
import {
  type GameBlob,
  type Mark,
  type Symbol,
  marksFor,
  playerBySeat,
  readMarks,
  readRules,
  readStatus,
  readWinner,
} from "../rules/read"

export type Strength = "easy" | "hard"

export type ChosenMove = { x: number; y: number; line?: string }

const DIRS: Array<[number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
]

export function menuCells(game: GameBlob, symbol: Symbol, limit = 24): ChosenMove[] {
  return nearest(legalCells(game, symbol), readMarks(game), limit)
}

export function legalCells(game: GameBlob, symbol: Symbol): ChosenMove[] {
  const player = playerBySeat(game, symbol)
  if (!player || readStatus(game) !== "active") return []
  const marks = readMarks(game)
  const span = bounds(marks)
  const cells: ChosenMove[] = []
  if (!span) return [{ x: 0, y: 0 }]
  for (let x = span.minX - 2; x <= span.maxX + 2; x += 1) {
    for (let y = span.minY - 2; y <= span.maxY + 2; y += 1) {
      const action: PlaceAction = { type: "place", x, y, playerId: player.playerId }
      const result = apply(game, action, 0)
      if (!result.error) cells.push({ x, y })
    }
  }
  return cells
}

const BLUNDER_RATE: Record<Strength, number> = { easy: 0.75, hard: 0.2 }
const SLIP_RATE: Record<Strength, number> = { easy: 0.7, hard: 0.12 }

export function chooseSearchMove(
  game: GameBlob,
  symbol: Symbol,
  strength: Strength,
  deadline = Date.now() + 280,
  random: () => number = Math.random,
): ChosenMove {
  const cells = legalCells(game, symbol)
  if (cells.length === 0) return { x: 0, y: 0 }
  const winning = cells.find((cell) => winsOn(game, symbol, cell))
  if (winning) return winning

  const blocks = cells.filter((cell) => !opponentWinsAfter(game, symbol, cell))
  const threatened = blocks.length > 0 && blocks.length < cells.length
  if (threatened && random() < BLUNDER_RATE[strength]) {
    const misses = cells.filter((cell) => !blocks.some((block) => block.x === cell.x && block.y === cell.y))
    if (misses.length > 0) return pickAt(misses, random)
  }

  if (strength === "easy") {
    const best = easy(game, symbol, cells)
    if (random() < SLIP_RATE.easy) {
      const others = cells.filter((cell) => cell.x !== best.x || cell.y !== best.y)
      if (others.length > 0) return pickAt(others, random)
    }
    return best
  }

  let best = easy(game, symbol, cells)
  let depth = 1
  while (depth <= 3 && Date.now() < deadline) {
    const ranked = minimaxRoot(game, symbol, cells, depth, deadline)
    if (ranked) best = ranked
    depth += 1
  }
  if (random() < SLIP_RATE.hard) {
    const others = cells.filter(
      (cell) => (cell.x !== best.x || cell.y !== best.y) && !opponentWinsAfter(game, symbol, cell),
    )
    if (others.length > 0) return pickAt(others, random)
  }
  return best
}

function pickAt(cells: ChosenMove[], random: () => number): ChosenMove {
  const index = Math.floor(random() * cells.length)
  return cells[Math.min(cells.length - 1, Math.max(0, index))]
}

function easy(game: GameBlob, symbol: Symbol, cells: ChosenMove[]): ChosenMove {
  const safe = cells.filter((cell) => !opponentWinsAfter(game, symbol, cell))
  const pool = safe.length > 0 ? safe : cells
  const center = centroid(readMarks(game))
  return [...pool].sort((a, b) => scoreEasy(game, symbol, b, center) - scoreEasy(game, symbol, a, center))[0]
}

function scoreEasy(game: GameBlob, symbol: Symbol, cell: ChosenMove, center: { x: number; y: number }): number {
  const player = playerBySeat(game, symbol)
  if (!player) return 0
  const result = apply(game, { type: "place", x: cell.x, y: cell.y, playerId: player.playerId }, 0)
  const closeness = -Math.abs(cell.x - center.x) - Math.abs(cell.y - center.y)
  return potential(readMarks(result.game), symbol, readRules(game).winLength) * 10 + closeness
}

function minimaxRoot(game: GameBlob, symbol: Symbol, cells: ChosenMove[], depth: number, deadline: number): ChosenMove | null {
  const player = playerBySeat(game, symbol)
  if (!player) return null
  let best: ChosenMove | null = null
  let bestScore = -Infinity
  const ordered = [...cells].sort((a, b) => distance(a, centroid(readMarks(game))) - distance(b, centroid(readMarks(game))))
  const limited = ordered.slice(0, 18)
  for (const cell of limited) {
    if (Date.now() > deadline) break
    const result = apply(game, { type: "place", x: cell.x, y: cell.y, playerId: player.playerId }, 0)
    const score = minimax(result.game, symbol, depth - 1, -Infinity, Infinity, false, deadline)
    if (score > bestScore) {
      bestScore = score
      best = cell
    }
  }
  return best
}

function minimax(
  game: GameBlob,
  me: Symbol,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  deadline: number,
): number {
  const winner = readWinner(game)
  if (winner === me) return 1000 + depth
  if (winner && winner !== me) return -1000 - depth
  if (depth === 0 || Date.now() > deadline || readStatus(game) !== "active") return heuristic(game, me)

  const symbol: Symbol = maximizing ? me : me === "X" ? "O" : "X"
  const cells = nearest(legalCells(game, symbol), readMarks(game), 14)
  if (cells.length === 0) return heuristic(game, me)
  let value = maximizing ? -Infinity : Infinity
  for (const cell of cells) {
    const player = playerBySeat(game, symbol)
    if (!player) break
    const result = apply(game, { type: "place", x: cell.x, y: cell.y, playerId: player.playerId }, 0)
    const score = minimax(result.game, me, depth - 1, alpha, beta, !maximizing, deadline)
    if (maximizing) {
      value = Math.max(value, score)
      alpha = Math.max(alpha, value)
    } else {
      value = Math.min(value, score)
      beta = Math.min(beta, value)
    }
    if (alpha >= beta) break
  }
  return value
}

function heuristic(game: GameBlob, me: Symbol): number {
  const rules = readRules(game)
  const other: Symbol = me === "X" ? "O" : "X"
  return potential(readMarks(game), me, rules.winLength) * 10 - potential(readMarks(game), other, rules.winLength) * 12
}

function potential(marks: Mark[], symbol: Symbol, winLength: number): number {
  const mine = marksFor(marks, symbol)
  const cells = new Set(mine.map((mark) => `${mark.x},${mark.y}`))
  let score = 0
  for (const mark of mine) {
    for (const [dx, dy] of DIRS) {
      let run = 1
      for (let step = 1; step < winLength; step += 1) {
        if (!cells.has(`${mark.x + dx * step},${mark.y + dy * step}`)) break
        run += 1
      }
      if (run >= 2) score += run * run
    }
  }
  return score
}

function winsOn(game: GameBlob, symbol: Symbol, cell: ChosenMove): boolean {
  const player = playerBySeat(game, symbol)
  if (!player) return false
  const result = apply(game, { type: "place", x: cell.x, y: cell.y, playerId: player.playerId }, 0)
  return readWinner(result.game) === symbol
}

function opponentWinsAfter(game: GameBlob, symbol: Symbol, cell: ChosenMove): boolean {
  const player = playerBySeat(game, symbol)
  if (!player) return false
  const result = apply(game, { type: "place", x: cell.x, y: cell.y, playerId: player.playerId }, 0)
  if (result.error || readWinner(result.game)) return false
  const other: Symbol = symbol === "X" ? "O" : "X"
  return legalCells(result.game, other).some((reply) => winsOn(result.game, other, reply))
}

function nearest(cells: ChosenMove[], marks: Mark[], limit: number): ChosenMove[] {
  const center = centroid(marks)
  return [...cells].sort((a, b) => distance(a, center) - distance(b, center)).slice(0, limit)
}

function centroid(marks: Mark[]): { x: number; y: number } {
  if (marks.length === 0) return { x: 0, y: 0 }
  const sum = marks.reduce((acc, mark) => ({ x: acc.x + mark.x, y: acc.y + mark.y }), { x: 0, y: 0 })
  return { x: sum.x / marks.length, y: sum.y / marks.length }
}

function distance(cell: ChosenMove, center: { x: number; y: number }): number {
  return Math.abs(cell.x - center.x) + Math.abs(cell.y - center.y)
}

function bounds(marks: Mark[]): { minX: number; maxX: number; minY: number; maxY: number } | null {
  if (marks.length === 0) return null
  return marks.reduce(
    (box, mark) => ({
      minX: Math.min(box.minX, mark.x),
      maxX: Math.max(box.maxX, mark.x),
      minY: Math.min(box.minY, mark.y),
      maxY: Math.max(box.maxY, mark.y),
    }),
    { minX: marks[0].x, maxX: marks[0].x, minY: marks[0].y, maxY: marks[0].y },
  )
}
