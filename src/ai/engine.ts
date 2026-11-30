import type { MLCEngine } from "@mlc-ai/web-llm"
import { chooseSearchMove, legalCells, menuCells, type ChosenMove, type Strength } from "../../shared/ai/search"
import { buildPrompt, LOCAL_MODEL_ID, parsePick } from "../../shared/ai/prompt"
import type { GameBlob, Symbol } from "../../shared/rules/read"

export type ModelProgress = {
  progress: number
  loadedBytes: number
  totalBytes: number
  label: string
}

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
const listeners = new Set<(report: ModelProgress) => void>()
let loadedBytes = 0
let totalBytes = 0
let phase: "download" | "load" = "download"
let emitTimer = 0
let pendingReport: ModelProgress | null = null

const modelUrl = `https://huggingface.co/mlc-ai/${LOCAL_MODEL_ID}/resolve/main/`
let modelCached: boolean | null = null
let modelCacheCheck: Promise<boolean> | null = null
const modelCacheListeners = new Set<(ready: boolean) => void>()

export function localModelReady() {
  return engine !== null
}

export function pinModelStorage() {
  const storage = navigator.storage
  if (!storage?.persist) return
  void storage.persist()
}

export function watchLocalModel(listener: (ready: boolean) => void) {
  modelCacheListeners.add(listener)
  if (modelCached === true) listener(true)
  else void localModelCached().then(listener)
  return () => {
    modelCacheListeners.delete(listener)
  }
}

export function localModelCached() {
  if (engine || modelCached === true) {
    publishCached(true)
    return Promise.resolve(true)
  }
  if (!modelCacheCheck) {
    modelCacheCheck = modelFilesCached()
      .then((ready) => {
        publishCached(engine !== null || ready)
        return engine !== null || ready
      })
      .catch(() => false)
      .finally(() => {
        modelCacheCheck = null
      })
  }
  return modelCacheCheck
}

function publishCached(ready: boolean) {
  modelCached = ready
  for (const listener of modelCacheListeners) listener(ready)
}

async function modelFilesCached() {
  if (typeof caches === "undefined") return false
  const cache = await caches.open("webllm/model")
  const jsonUrl = new URL("tensor-cache.json", modelUrl).href
  const keys = (await cache.keys()).map((request) => request.url)
  if (!keys.includes(jsonUrl)) return false
  const response = await cache.match(jsonUrl)
  if (!response) return false
  const list = (await response.json()) as { records?: { dataPath?: string }[] }
  const records = list.records ?? []
  if (records.length === 0) return false
  return records.every((record) => typeof record.dataPath === "string" && keys.includes(new URL(record.dataPath, modelUrl).href))
}

export async function loadLocalModel(onProgress: (report: ModelProgress) => void) {
  listeners.add(onProgress)
  try {
    if (engine) {
      onProgress(finishedReport())
      return engine
    }
    if (!loading) {
      pinModelStorage()
      loadedBytes = 0
      totalBytes = 0
      phase = "download"
      const stopTracking = trackModelBytes((delta, extraTotal) => {
        if (phase === "load") return
        loadedBytes += delta
        totalBytes += extraTotal
        emitProgress(false)
      })
      loading = import("@mlc-ai/web-llm")
        .then(({ CreateMLCEngine }) =>
          CreateMLCEngine(LOCAL_MODEL_ID, {
            initProgressCallback: (report) => noteLibraryReport(report.text, report.progress),
          }),
        )
        .finally(stopTracking)
    }
    engine = await loading
    publishCached(true)
    onProgress(finishedReport())
    return engine
  } catch (error) {
    loading = null
    void localModelCached()
    throw error
  } finally {
    listeners.delete(onProgress)
  }
}

function finishedReport(): ModelProgress {
  return { progress: 1, loadedBytes, totalBytes: totalBytes || loadedBytes, label: "Downloading model" }
}

function noteLibraryReport(text: string, progress: number) {
  if (progress >= 1 || text.startsWith("Finish")) {
    emitProgress(true, finishedReport())
    return
  }
  const amount = text.match(/(\d+(?:\.\d+)?)MB/)
  const reported = amount ? Math.round(Number(amount[1]) * 1024 * 1024) : 0
  if (/Loading GPU shader|Loading model from cache/.test(text)) phase = "load"
  if (reported > loadedBytes) loadedBytes = reported
  if (progress > 0.01 && reported > 0) totalBytes = Math.max(totalBytes, Math.round(reported / progress))
  emitProgress(false)
}

function emitProgress(force: boolean, report = currentReport()) {
  if (!force && emitTimer) {
    pendingReport = report
    return
  }
  if (!force) {
    pendingReport = report
    emitTimer = window.setTimeout(() => {
      emitTimer = 0
      const next = pendingReport
      pendingReport = null
      if (next) deliver(next)
    }, 80)
    return
  }
  window.clearTimeout(emitTimer)
  emitTimer = 0
  pendingReport = null
  deliver(report)
}

function deliver(report: ModelProgress) {
  for (const listener of listeners) listener(report)
}

function currentReport(): ModelProgress {
  const progress = totalBytes > 0 ? Math.min(0.99, loadedBytes / totalBytes) : 0
  return {
    progress,
    loadedBytes,
    totalBytes,
    label: phase === "load" ? "Loading model" : "Downloading model",
  }
}

function trackModelBytes(onBytes: (loadedDelta: number, totalDelta: number) => void) {
  if (typeof window === "undefined") return () => undefined
  const originalFetch = window.fetch.bind(window)

  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init)
    const url = response.url || requestUrl(input)
    if (!response.body || !isModelUrl(url)) return response
    const length = Number(response.headers.get("content-length"))
    if (Number.isFinite(length) && length > 0) onBytes(0, length)
    const [forCaller, forCount] = response.body.tee()
    void drain(forCount, onBytes)
    return new Response(forCaller, {
      headers: new Headers(response.headers),
      status: response.status,
      statusText: response.statusText,
    })
  }

  return () => {
    window.fetch = originalFetch
  }
}

async function drain(stream: ReadableStream<Uint8Array>, onBytes: (loadedDelta: number, totalDelta: number) => void) {
  const reader = stream.getReader()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return
      onBytes(value.byteLength, 0)
    }
  } catch {
    // The page left while a file was still coming in.
  }
}

function requestUrl(input: RequestInfo | URL) {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.href
  return input.url
}

function isModelUrl(url: string) {
  return /huggingface|githubusercontent\.com\/mlc-ai/i.test(url)
}

export async function chooseGenerative(
  game: GameBlob,
  symbol: Symbol,
  persona: string,
  onProgress: (report: ModelProgress) => void,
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
