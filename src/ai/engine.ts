import type { MLCEngine } from "@mlc-ai/web-llm"
import { chooseSearchMove, legalCells, menuCells, type ChosenMove, type Strength } from "../../shared/ai/search"
import { buildPrompt, LOCAL_MODEL_ID, parsePick } from "../../shared/ai/prompt"
import type { GameBlob, Symbol } from "../../shared/rules/read"

type Progress = { progress: number; text: string }

let worker: Worker | null = null

export function chooseSearch(game: GameBlob, symbol: Symbol, strength: Strength): Promise<ChosenMove> {
  const plain = JSON.parse(JSON.stringify(game)) as GameBlob
  const fallback = () => chooseSearchMove(plain, symbol, strength === "hard" ? "easy" : strength)
  if (typeof Worker === "undefined") return Promise.resolve(chooseSearchMove(plain, symbol, strength))
  return new Promise((resolve) => {
    try {
      const current = worker ?? new Worker(new URL("./searchWorker.ts", import.meta.url), { type: "module" })
      worker = current
      const timer = window.setTimeout(() => {
        current.removeEventListener("message", onMessage)
        resolve(fallback())
      }, strength === "hard" ? 900 : 400)
      const onMessage = (event: MessageEvent<ChosenMove>) => {
        window.clearTimeout(timer)
        resolve(event.data)
      }
      current.addEventListener("message", onMessage, { once: true })
      current.postMessage({ game: plain, symbol, strength })
    } catch {
      resolve(fallback())
    }
  })
}

let engine: MLCEngine | null = null
let loading: Promise<MLCEngine> | null = null

export async function loadLocalModel(onProgress: (report: Progress) => void) {
  if (engine) return engine
  if (!loading) {
    loading = import("@mlc-ai/web-llm").then(({ CreateMLCEngine }) =>
      CreateMLCEngine(LOCAL_MODEL_ID, {
        initProgressCallback: (report) => onProgress({ progress: report.progress, text: report.text }),
      }),
    )
  }
  try {
    engine = await loading
    return engine
  } catch (error) {
    loading = null
    throw error
  }
}

export async function chooseGenerative(
  game: GameBlob,
  symbol: Symbol,
  persona: string,
  onProgress: (report: Progress) => void,
): Promise<ChosenMove> {
  const cells = menuCells(game, symbol, 24)
  if (cells.length === 0) return chooseSearch(game, symbol, "hard")
  try {
    const model = await loadLocalModel(onProgress)
    const prompt = buildPrompt(game, symbol, cells, persona)
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const reply = await model.chat.completions.create({
        messages: [
          { role: "system", content: "Reply with one JSON object and nothing else." },
          { role: "user", content: prompt },
        ],
        temperature: 0.2,
        max_tokens: 60,
      })
      await model.resetChat()
      const parsed = parsePick(reply.choices[0]?.message?.content ?? "", cells.length)
      if (parsed && legalCells(game, symbol).some((cell) => cell.x === cells[parsed.pick].x && cell.y === cells[parsed.pick].y)) {
        return { ...cells[parsed.pick], line: parsed.line }
      }
    }
  } catch (error) {
    console.warn("Local model fell back to search", error)
  }
  return chooseSearch(game, symbol, "hard")
}
