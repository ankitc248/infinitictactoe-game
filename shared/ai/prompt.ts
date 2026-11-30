import type { ChosenMove } from "./search"
import { ageOf, readMarks, readRules, type Symbol } from "../rules/read"
import type { GameBlob } from "../rules/read"

export const LOCAL_MODEL_ID = "SmolLM2-360M-Instruct-q4f16_1-MLC"
export const LOCAL_MODEL_NAME = "SmolLM2 360M"

export function buildPrompt(game: GameBlob, symbol: Symbol, cells: ChosenMove[], persona: string): string {
  const rules = readRules(game)
  const marks = readMarks(game)
  const board = marks.length
    ? marks
        .map((mark) => `${mark.symbol} (${mark.x},${mark.y}) age ${ageOf(mark, marks)}`)
        .join("\n")
    : "empty"
  const menu = cells.map((cell, index) => `${index}: (${cell.x},${cell.y})`).join("\n")
  return [
    rules.boardSize
      ? `You play ${symbol} on a ${rules.boardSize} by ${rules.boardSize} board. Columns and rows are numbered from 0.`
      : `You play ${symbol} in infinite tic-tac-toe.`,
    `Each player keeps at most ${rules.maxMarksPerPlayer} marks. Placing another removes that player's oldest mark first.`,
    `${rules.winLength} adjacent marks in a horizontal, vertical, or diagonal line wins.`,
    `Persona: ${persona}`,
    "Marks:",
    board,
    "Legal moves:",
    menu,
    'Reply with JSON only: {"pick": <index>}',
  ].join("\n")
}

export function parsePick(text: string, count: number): { pick: number; line?: string } | null {
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    const parsed = JSON.parse(match[0]) as { pick?: unknown; line?: unknown }
    const pick = typeof parsed.pick === "number" ? parsed.pick : Number(parsed.pick)
    if (!Number.isInteger(pick) || pick < 0 || pick >= count) return null
    const line = typeof parsed.line === "string" ? parsed.line.trim().slice(0, 80) : undefined
    return { pick, line: line || undefined }
  } catch {
    return null
  }
}
