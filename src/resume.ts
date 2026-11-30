import { isRecord, type GameBlob } from "../shared/rules/read"

const KEY = "infinitictactoe.game"

export type AiMode = "easy" | "hard" | "generative"

export type SavedAi = {
  kind: "ai"
  mode: AiMode
  game: GameBlob
  youWins: number
  youLosses: number
  oppWins: number
  oppLosses: number
}

export type SavedRoom = {
  kind: "room"
  code: string
  youWins: number
  youLosses: number
  oppWins: number
  oppLosses: number
  scored: boolean
}

export type SavedGame = SavedAi | SavedRoom

export function readResume(): SavedGame | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    return parseResume(JSON.parse(raw))
  } catch {
    return null
  }
}

export function saveResume(game: SavedGame) {
  try {
    localStorage.setItem(KEY, JSON.stringify(game))
  } catch {
    /* a full or blocked store just skips the shortcut */
  }
}

export function clearResume() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* already gone */
  }
}

export function clearResumeIfRoom(code: string) {
  const saved = readResume()
  if (saved?.kind === "room" && saved.code === code) clearResume()
}

function parseResume(value: unknown): SavedGame | null {
  if (!isRecord(value)) return null
  if (value.kind === "ai") return parseAi(value)
  if (value.kind === "room") return parseRoom(value)
  return null
}

function parseAi(value: Record<string, unknown>): SavedAi | null {
  if (!isRecord(value.game)) return null
  const status = value.game.status
  if (status !== "active" && status !== "finished") return null
  if (!Array.isArray(value.game.marks)) return null
  const mode = value.mode === "easy" || value.mode === "hard" || value.mode === "generative" ? value.mode : null
  if (!mode) return null
  return {
    kind: "ai",
    mode,
    game: value.game,
    youWins: count(value.youWins),
    youLosses: count(value.youLosses),
    oppWins: count(value.oppWins),
    oppLosses: count(value.oppLosses),
  }
}

function parseRoom(value: Record<string, unknown>): SavedRoom | null {
  if (typeof value.code !== "string" || !/^\d{6}$/.test(value.code)) return null
  return {
    kind: "room",
    code: value.code,
    youWins: count(value.youWins),
    youLosses: count(value.youLosses),
    oppWins: count(value.oppWins),
    oppLosses: count(value.oppLosses),
    scored: value.scored === true,
  }
}

function count(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0
}
