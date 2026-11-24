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
  readStatus,
  readTurn,
  readVersion,
} from "./read"

export type PlaceAction = { type: "place"; x: number; y: number; playerId: string }
export type JoinAction = { type: "join"; playerId: string; name: string }
export type StartAction = { type: "start"; playerId: string }
export type HeartbeatAction = { type: "heartbeat"; playerId: string }
export type Action = PlaceAction | JoinAction | StartAction | HeartbeatAction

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

export function freshMatch(players: Player[], rules?: Record<string, unknown>): GameBlob {
  const game = createGame({ players, rules })
  game.status = "active"
  return game
}

export function apply(game: GameBlob, action: Action, now: number): ApplyResult {
  const next: GameBlob = clone(game)
  if (action.type === "join") return join(next, action, now)
  if (action.type === "start") return start(next, action, now)
  if (action.type === "heartbeat") return heartbeat(next, action, now)
  return place(next, action, now)
}

export function hasLine(marks: Mark[], symbol: Symbol, winLength: number): boolean {
  const mine = marksFor(marks, symbol)
  const cells = new Set(mine.map((mark) => key(mark.x, mark.y)))
  for (const mark of mine) {
    for (const [dx, dy] of DIRS) {
      let connected = true
      for (let step = 0; step < winLength; step += 1) {
        if (!cells.has(key(mark.x + dx * step, mark.y + dy * step))) {
          connected = false
          break
        }
      }
      if (connected) return true
    }
  }
  return false
}

function place(game: GameBlob, action: PlaceAction, now: number): ApplyResult {
  if (readStatus(game) !== "active") return { game, error: "Match is not active" }
  const player = readPlayers(game).find((item) => item.playerId === action.playerId)
  if (!player) return { game, error: "You are not in this match" }
  if (readTurn(game) !== player.seat) return { game, error: "Not your turn" }

  const rules = readRules(game)
  const x = Math.trunc(action.x)
  const y = Math.trunc(action.y)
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
    return { game }
  }

  game.turn = player.seat === "X" ? "O" : "X"
  game.winner = null
  return { game }
}

function join(game: GameBlob, action: JoinAction, now: number): ApplyResult {
  if (readStatus(game) !== "lobby") return { game, error: "This room is no longer open" }
  const players = readPlayers(game)
  if (players.some((player) => player.playerId === action.playerId)) return { game }
  if (players.length >= 2) return { game, error: "Room is full" }
  const seat: Symbol = players.some((player) => player.seat === "X") ? "O" : "X"
  const name = action.name.trim().slice(0, 16) || "Player"
  game.players = [...players, { playerId: action.playerId, name, seat, lastSeenAt: now }]
  return { game }
}

function start(game: GameBlob, action: StartAction, now: number): ApplyResult {
  if (readStatus(game) !== "lobby") return { game, error: "Match already started" }
  const players = readPlayers(game).map((player) =>
    player.playerId === action.playerId ? { ...player, lastSeenAt: now } : player,
  )
  const host = players.find((player) => player.playerId === action.playerId)
  if (!host || host.seat !== "X") return { game, error: "Only the host can start" }
  if (players.length < 2) return { game, error: "Waiting for the other player" }
  game.players = players
  game.status = "active"
  game.turn = "X"
  game.winner = null
  game.marks = readMarks(game)
  return { game }
}

function heartbeat(game: GameBlob, action: HeartbeatAction, now: number): ApplyResult {
  const players = readPlayers(game)
  if (!players.some((player) => player.playerId === action.playerId)) {
    return { game, error: "You are not in this match" }
  }
  game.players = players.map((player) =>
    player.playerId === action.playerId ? { ...player, lastSeenAt: now } : player,
  )
  return { game }
}

function clone(game: GameBlob): GameBlob {
  return JSON.parse(JSON.stringify(game)) as GameBlob
}

function key(x: number, y: number): string {
  return `${x},${y}`
}
