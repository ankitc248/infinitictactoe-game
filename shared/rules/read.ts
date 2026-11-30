export type Symbol = "X" | "O"

export type Mark = {
  x: number
  y: number
  symbol: Symbol
  seq: number
  playerId: string
  placedAt: number
}

export type Player = {
  playerId: string
  name: string
  seat: Symbol
  lastSeenAt: number
}

export type GameStatus = "lobby" | "active" | "finished"

export type Rules = {
  winLength: number
  maxMarksPerPlayer: number
  refresh: string
  boardSize: number | null
}

export const DEFAULT_RULES: Rules = {
  winLength: 3,
  maxMarksPerPlayer: 3,
  refresh: "oldest-own",
  boardSize: null,
}

export type GameBlob = Record<string, unknown>

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function readRules(game: GameBlob): Rules {
  const raw = isRecord(game.rules) ? game.rules : {}
  const winLength = numberOr(raw.winLength, DEFAULT_RULES.winLength)
  const maxMarksPerPlayer = numberOr(raw.maxMarksPerPlayer, DEFAULT_RULES.maxMarksPerPlayer)
  const refresh = typeof raw.refresh === "string" ? raw.refresh : DEFAULT_RULES.refresh
  const boardSize = numberOr(raw.boardSize, Number.NaN)
  return {
    winLength: Math.max(2, Math.floor(winLength)),
    maxMarksPerPlayer: Math.max(1, Math.floor(maxMarksPerPlayer)),
    refresh,
    boardSize: Number.isFinite(boardSize) && boardSize >= 1 ? Math.floor(boardSize) : null,
  }
}

export function readStatus(game: GameBlob): GameStatus {
  return game.status === "lobby" || game.status === "active" || game.status === "finished"
    ? game.status
    : "lobby"
}

export function readTurn(game: GameBlob): Symbol {
  return game.turn === "O" ? "O" : "X"
}

export function readWinner(game: GameBlob): Symbol | null {
  return game.winner === "X" || game.winner === "O" ? game.winner : null
}

export function readVersion(game: GameBlob): number {
  return numberOr(game.version, 0)
}

export function readDeadline(game: GameBlob): number | null {
  return typeof game.turnDeadline === "number" && Number.isFinite(game.turnDeadline) ? game.turnDeadline : null
}

export function readPaused(game: GameBlob): boolean {
  return game.paused === true
}

export function readPauseReason(game: GameBlob): "left" | null {
  return game.pauseReason === "left" ? "left" : null
}

export function readForfeitSeat(game: GameBlob): Symbol | null {
  return game.forfeitSeat === "X" || game.forfeitSeat === "O" ? game.forfeitSeat : null
}

export function readRematchReady(game: GameBlob): string[] {
  if (!Array.isArray(game.rematchReady)) return []
  return game.rematchReady.filter((id): id is string => typeof id === "string")
}

export function readCountdownEndsAt(game: GameBlob): number | null {
  return typeof game.countdownEndsAt === "number" && Number.isFinite(game.countdownEndsAt) ? game.countdownEndsAt : null
}

export function readPauseRemaining(game: GameBlob): number | null {
  return typeof game.pauseRemainingMs === "number" && Number.isFinite(game.pauseRemainingMs)
    ? game.pauseRemainingMs
    : null
}

export function readMarks(game: GameBlob): Mark[] {
  if (!Array.isArray(game.marks)) return []
  const marks: Mark[] = []
  for (const item of game.marks) {
    if (!isRecord(item)) continue
    const x = numberOr(item.x, Number.NaN)
    const y = numberOr(item.y, Number.NaN)
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    if (item.symbol !== "X" && item.symbol !== "O") continue
    if (typeof item.playerId !== "string") continue
    marks.push({
      x: Math.trunc(x),
      y: Math.trunc(y),
      symbol: item.symbol,
      seq: numberOr(item.seq, 0),
      playerId: item.playerId,
      placedAt: numberOr(item.placedAt, 0),
    })
  }
  return marks
}

export function readPlayers(game: GameBlob): Player[] {
  if (!Array.isArray(game.players)) return []
  const players: Player[] = []
  for (const item of game.players) {
    if (!isRecord(item)) continue
    if (typeof item.playerId !== "string") continue
    if (item.seat !== "X" && item.seat !== "O") continue
    players.push({
      playerId: item.playerId,
      name: typeof item.name === "string" && item.name.trim() ? item.name.trim().slice(0, 16) : "Player",
      seat: item.seat,
      lastSeenAt: numberOr(item.lastSeenAt, 0),
    })
  }
  return players
}

export function playerById(game: GameBlob, playerId: string): Player | undefined {
  return readPlayers(game).find((player) => player.playerId === playerId)
}

export function playerBySeat(game: GameBlob, seat: Symbol): Player | undefined {
  return readPlayers(game).find((player) => player.seat === seat)
}

export function marksFor(marks: Mark[], symbol: Symbol): Mark[] {
  return marks.filter((mark) => mark.symbol === symbol).sort((a, b) => a.seq - b.seq)
}

export function ageOf(mark: Mark, marks: Mark[]): number {
  const mine = marksFor(marks, mark.symbol)
  const index = mine.findIndex((item) => item.seq === mark.seq)
  return index === -1 ? mine.length : index + 1
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}
