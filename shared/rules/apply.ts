import {
  DEFAULT_RULES,
  type GameBlob,
  type Mark,
  type Player,
  type Symbol,
  marksFor,
  readMarks,
  readPlayers,
  readRules,
  readCountdownEndsAt,
  readRematchReady,
  readStatus,
  readTurn,
  readVersion,
  isRecord,
} from "./read"

export type PlaceAction = { type: "place"; x: number; y: number; playerId: string }
export type JoinAction = { type: "join"; playerId: string; name: string }
export type StartAction = { type: "start"; playerId: string }
export type HeartbeatAction = { type: "heartbeat"; playerId: string }
export type ForfeitAction = { type: "forfeit"; playerId: string }
export type TimeoutAction = { type: "timeout"; playerId: string }
export type LeaveAction = { type: "leave"; playerId: string }
export type ResumeAction = { type: "resume"; playerId: string }
export type ReadyAction = { type: "ready"; playerId: string }
export type Action =
  | PlaceAction
  | JoinAction
  | StartAction
  | HeartbeatAction
  | ForfeitAction
  | TimeoutAction
  | LeaveAction
  | ResumeAction
  | ReadyAction

export const TURN_LIMIT_MS = 5000
export const AWAY_MS = 45_000
export const COUNTDOWN_MS = 3000

export type ApplyResult = { game: GameBlob; error?: string }

const DIRS: Array<[number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
]

export function createGame(seed: { players?: Player[]; rules?: Record<string, unknown> } = {}): GameBlob {
  return {
    status: "lobby",
    version: 0,
    turn: "X",
    winner: null,
    rules: { ...DEFAULT_RULES, ...(seed.rules ?? {}) },
    players: seed.players ?? [],
    marks: [],
  }
}

export function freshMatch(players: Player[], rules?: Record<string, unknown>, now = Date.now()): GameBlob {
  const game = createGame({ players, rules })
  game.status = "active"
  game.turnDeadline = now + TURN_LIMIT_MS
  return game
}

export function apply(game: GameBlob, action: Action, now: number): ApplyResult {
  const next: GameBlob = clone(game)
  if (action.type === "join") return join(next, action, now)
  if (action.type === "start") return start(next, action, now)
  if (action.type === "heartbeat") return heartbeat(next, action, now)
  if (action.type === "forfeit") return forfeit(next, action, now)
  if (action.type === "timeout") return timeout(next, action, now)
  if (action.type === "leave") return leave(next, action, now)
  if (action.type === "resume") return resume(next, action, now)
  if (action.type === "ready") return ready(next, action, now)
  return place(next, action, now)
}

export function startRematch(game: GameBlob, now: number): ApplyResult {
  const next = clone(game)
  if (readStatus(next) !== "finished") return { game: next, error: "This match is still going" }
  const ends = readCountdownEndsAt(next)
  if (ends === null) return { game: next, error: "Both players are not ready" }
  if (now + 500 < ends) return { game: next, error: "There's still time" }
  const players = readPlayers(next)
  const readyIds = readRematchReady(next)
  if (players.length < 2 || !players.every((player) => readyIds.includes(player.playerId))) {
    return { game: next, error: "Both players are not ready" }
  }
  const swapped: Player[] = players.map((player) => ({
    ...player,
    seat: player.seat === "X" ? "O" : "X",
    lastSeenAt: now,
  }))
  const rules = isRecord(next.rules) ? next.rules : {}
  return { game: freshMatch(swapped, rules, now) }
}

export function winningCells(marks: Mark[], symbol: Symbol, winLength: number): Array<{ x: number; y: number }> | null {
  const mine = marksFor(marks, symbol)
  const cells = new Set(mine.map((mark) => key(mark.x, mark.y)))
  for (const mark of mine) {
    for (const [dx, dy] of DIRS) {
      const line: Array<{ x: number; y: number }> = []
      for (let step = 0; step < winLength; step += 1) {
        const x = mark.x + dx * step
        const y = mark.y + dy * step
        if (!cells.has(key(x, y))) break
        line.push({ x, y })
      }
      if (line.length === winLength) return line
    }
  }
  return null
}

export function hasLine(marks: Mark[], symbol: Symbol, winLength: number): boolean {
  return winningCells(marks, symbol, winLength) !== null
}

function place(game: GameBlob, action: PlaceAction, now: number): ApplyResult {
  if (game.paused === true) return { game, error: "Match is paused" }
  if (readStatus(game) !== "active") return { game, error: "Match is not active" }
  const player = readPlayers(game).find((item) => item.playerId === action.playerId)
  if (!player) return { game, error: "You're not in this match" }
  if (readTurn(game) !== player.seat) return { game, error: "It's not your turn" }

  const rules = readRules(game)
  const x = Math.trunc(action.x)
  const y = Math.trunc(action.y)
  if (rules.boardSize !== null && (x < 0 || y < 0 || x >= rules.boardSize || y >= rules.boardSize)) {
    return { game, error: "That cell is off the board" }
  }
  let marks = readMarks(game)

  if (rules.refresh === "oldest-own") {
    const mine = marksFor(marks, player.seat)
    if (mine.length >= rules.maxMarksPerPlayer) {
      const oldest = mine[0]
      marks = marks.filter((mark) => mark.seq !== oldest.seq)
    }
  }

  if (marks.some((mark) => mark.x === x && mark.y === y)) {
    return { game, error: "That cell is taken" }
  }

  const seq = marks.reduce((max, mark) => Math.max(max, mark.seq), 0) + 1
  marks = [
    ...marks,
    { x, y, symbol: player.seat, seq, playerId: player.playerId, placedAt: now },
  ]
  game.marks = marks
  game.version = readVersion(game) + 1

  if (hasLine(marks, player.seat, rules.winLength)) {
    game.winner = player.seat
    game.status = "finished"
    game.endReason = null
    game.forfeitSeat = null
    game.turnDeadline = null
    return { game }
  }

  game.turn = player.seat === "X" ? "O" : "X"
  game.winner = null
  game.turnDeadline = now + TURN_LIMIT_MS
  return { game }
}

function join(game: GameBlob, action: JoinAction, now: number): ApplyResult {
  const players = readPlayers(game)
  const name = action.name.trim().slice(0, 16) || "Player"
  const existing = players.find((player) => player.playerId === action.playerId)
  if (existing) {
    game.players = players.map((player) =>
      player.playerId === action.playerId ? { ...player, name, lastSeenAt: now } : player,
    )
    if (readStatus(game) === "active") syncPause(game, action.playerId, now)
    return { game }
  }
  if (readStatus(game) === "lobby") {
    if (players.length >= 2) return { game, error: "This room is full" }
    const seat: Symbol = players.some((player) => player.seat === "X") ? "O" : "X"
    game.players = [...players, { playerId: action.playerId, name, seat, lastSeenAt: now }]
    return { game }
  }
  const away = players.find((player) => now - player.lastSeenAt > AWAY_MS)
  if (!away) return { game, error: "This room has already started" }
  game.players = players.map((player) =>
    player.playerId === away.playerId
      ? { playerId: action.playerId, name, seat: player.seat, lastSeenAt: now }
      : player,
  )
  if (readStatus(game) === "active") syncPause(game, action.playerId, now)
  return { game }
}

function start(game: GameBlob, action: StartAction, now: number): ApplyResult {
  if (readStatus(game) !== "lobby") return { game, error: "This match already started" }
  const players = readPlayers(game).map((player) =>
    player.playerId === action.playerId ? { ...player, lastSeenAt: now } : player,
  )
  const host = players.find((player) => player.playerId === action.playerId)
  if (!host || host.seat !== "X") return { game, error: "Only the host can start" }
  if (players.length < 2) return { game, error: "Player has not joined yet" }
  game.players = players
  game.status = "active"
  game.turn = "X"
  game.winner = null
  game.marks = readMarks(game)
  game.paused = false
  game.pauseRemainingMs = null
  game.pauseReason = null
  game.endReason = null
  game.forfeitSeat = null
  game.turnDeadline = now + TURN_LIMIT_MS
  return { game }
}

function forfeit(game: GameBlob, action: ForfeitAction, now: number): ApplyResult {
  if (game.paused === true) return { game, error: "Match is paused" }
  if (readStatus(game) !== "active") return { game, error: "This match isn't active" }
  const players = readPlayers(game)
  const player = players.find((item) => item.playerId === action.playerId)
  if (!player) return { game, error: "You're not in this match" }
  game.players = players.map((item) => (item.playerId === action.playerId ? { ...item, lastSeenAt: now } : item))
  game.winner = player.seat === "X" ? "O" : "X"
  game.status = "finished"
  game.paused = false
  game.pauseRemainingMs = null
  game.pauseReason = null
  game.endReason = "forfeit"
  game.forfeitSeat = player.seat
  game.turnDeadline = null
  return { game }
}

function timeout(game: GameBlob, action: TimeoutAction, now: number): ApplyResult {
  if (game.paused === true) return { game, error: "Match is paused" }
  if (readStatus(game) !== "active") return { game, error: "This match isn't active" }
  const players = readPlayers(game)
  if (!players.some((player) => player.playerId === action.playerId)) {
    return { game, error: "You're not in this match" }
  }
  const deadline = typeof game.turnDeadline === "number" ? game.turnDeadline : null
  if (deadline === null || now + 300 < deadline) return { game, error: "There's still time" }
  if (players.some((player) => now - player.lastSeenAt > AWAY_MS)) {
    pauseMatch(game, now)
    return { game }
  }
  const seat = readTurn(game)
  game.turn = seat === "X" ? "O" : "X"
  game.winner = null
  game.turnDeadline = now + TURN_LIMIT_MS
  return { game }
}

function heartbeat(game: GameBlob, action: HeartbeatAction, now: number): ApplyResult {
  const players = readPlayers(game)
  if (!players.some((player) => player.playerId === action.playerId)) {
    return { game, error: "You're not in this match" }
  }
  game.players = players.map((player) =>
    player.playerId === action.playerId ? { ...player, lastSeenAt: now } : player,
  )
  if (readStatus(game) === "active") syncPause(game, action.playerId, now)
  return { game }
}

function leave(game: GameBlob, action: LeaveAction, now: number): ApplyResult {
  const players = readPlayers(game)
  if (!players.some((player) => player.playerId === action.playerId)) {
    return { game, error: "You're not in this match" }
  }
  game.players = players.map((player) =>
    player.playerId === action.playerId ? { ...player, lastSeenAt: 0 } : player,
  )
  if (readStatus(game) === "active") pauseMatch(game, now)
  return { game }
}

function syncPause(game: GameBlob, playerId: string, now: number) {
  const players = readPlayers(game)
  const away = players.some((player) => player.playerId !== playerId && now - player.lastSeenAt > AWAY_MS)
  if (away) pauseMatch(game, now)
}

function resume(game: GameBlob, action: ResumeAction, now: number): ApplyResult {
  if (readStatus(game) !== "active") return { game, error: "This match isn't active" }
  if (game.paused !== true) return { game, error: "This match isn't paused" }
  const players = readPlayers(game)
  if (!players.some((player) => player.playerId === action.playerId)) {
    return { game, error: "You're not in this match" }
  }
  game.players = players.map((player) => ({ ...player, lastSeenAt: now }))
  resumeMatch(game, now)
  return { game }
}

function ready(game: GameBlob, action: ReadyAction, now: number): ApplyResult {
  if (readStatus(game) !== "finished") return { game, error: "This match is still going" }
  const players = readPlayers(game)
  if (!players.some((player) => player.playerId === action.playerId)) {
    return { game, error: "You're not in this match" }
  }
  const ids = readRematchReady(game)
  if (!ids.includes(action.playerId)) ids.push(action.playerId)
  game.rematchReady = ids
  game.players = players.map((player) =>
    player.playerId === action.playerId ? { ...player, lastSeenAt: now } : player,
  )
  if (players.every((player) => ids.includes(player.playerId)) && readCountdownEndsAt(game) === null) {
    game.countdownEndsAt = now + COUNTDOWN_MS
  }
  return { game }
}

function pauseMatch(game: GameBlob, now: number) {
  if (readStatus(game) !== "active" || game.paused === true) return
  const deadline = typeof game.turnDeadline === "number" ? game.turnDeadline : null
  game.pauseRemainingMs = deadline === null ? TURN_LIMIT_MS : Math.max(0, deadline - now)
  game.paused = true
  game.pauseReason = "left"
  game.turnDeadline = null
}

function resumeMatch(game: GameBlob, now: number) {
  if (game.paused !== true) return
  const remaining = typeof game.pauseRemainingMs === "number" ? Math.max(0, game.pauseRemainingMs) : TURN_LIMIT_MS
  game.paused = false
  game.pauseRemainingMs = null
  game.pauseReason = null
  game.turnDeadline = now + remaining
}

function clone(game: GameBlob): GameBlob {
  return JSON.parse(JSON.stringify(game)) as GameBlob
}

function key(x: number, y: number): string {
  return `${x},${y}`
}
