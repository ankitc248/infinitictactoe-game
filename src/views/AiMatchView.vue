<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useRouter } from "vue-router"
import BoardCanvas from "../components/BoardCanvas.vue"
import ForfeitDialog from "../components/ForfeitDialog.vue"
import HelpButton from "../components/HelpButton.vue"
import ModelReady from "../components/ModelReady.vue"
import TurnBar from "../components/TurnBar.vue"
import { usePageLeaveWarning } from "../composables/usePageLeaveWarning"
import { usePlayer } from "../composables/usePlayer"
import { chooseGenerative, chooseSearch, loadLocalModel, localModelCached, localModelReady, pinModelStorage, type ModelProgress } from "../ai/engine"
import { clearResume, readResume, saveResume, type AiMode } from "../resume"
import { legalCells } from "../../shared/ai/search"
import { apply, COUNTDOWN_MS, freshMatch, TURN_LIMIT_MS } from "../../shared/rules/apply"
import { playerById, readDeadline, readMarks, readPauseReason, readPaused, readPlayers, readStatus, readTurn, readWinner, type GameBlob } from "../../shared/rules/read"

type Mode = AiMode

const router = useRouter()
const { playerId, displayName } = usePlayer()
const resumed = readResume()
const restored = resumed?.kind === "ai" ? resumed : null
const mode = ref<Mode>(restored?.mode ?? "hard")
const game = ref<GameBlob>(restored ? continueAi(restored.game) : makeGame())
const thinking = ref(false)
const forfeitOpen = ref(false)
const modelLoad = ref<ModelProgress | null>(null)
const modelCached = ref(false)
const warming = ref(false)
const ring = 2 * Math.PI * 15
const error = ref("")
const youWins = ref(restored?.youWins ?? 0)
const youLosses = ref(restored?.youLosses ?? 0)
const oppWins = ref(restored?.oppWins ?? 0)
const oppLosses = ref(restored?.oppLosses ?? 0)
const now = ref(Date.now())
let clock = 0

const you = computed(() => playerById(game.value, playerId)?.seat ?? "X")
const turn = computed(() => readTurn(game.value))
const winner = computed(() => readWinner(game.value))
const outcomeReady = ref(false)
let reveal = 0
const paused = computed(() => readStatus(game.value) === "active" && readPaused(game.value))
const count = ref<string | null>(null)
let countTimer = 0
const interactive = computed(() => readStatus(game.value) === "active" && !paused.value && turn.value === you.value && !thinking.value)

const modelSeat = computed(() => (you.value === "X" ? "O" : "X") as "X" | "O")
const turnNumber = computed(() => {
  const played = readMarks(game.value).length
  return readStatus(game.value) === "finished" ? Math.max(1, played) : played + 1
})
const turnSeat = computed(() => (readStatus(game.value) === "active" && !winner.value ? turn.value : null))
const seconds = computed(() => {
  if (readStatus(game.value) !== "active" || turn.value !== you.value) return null
  const deadline = readDeadline(game.value)
  if (deadline === null) return null
  const left = Math.ceil((deadline - now.value) / 1000)
  if (left <= 0) return null
  return Math.min(TURN_LIMIT_MS / 1000, left)
})
const left = ref(false)
const inProgress = computed(() => !left.value && readStatus(game.value) === "active")
usePageLeaveWarning(inProgress)

const loadedMb = computed(() => formatMb(modelLoad.value?.loadedBytes ?? 0))
const totalMb = computed(() => (modelLoad.value?.totalBytes ? formatMb(modelLoad.value.totalBytes) : ""))
const ringOffset = computed(() => {
  const total = modelLoad.value?.totalBytes ?? 0
  const loaded = modelLoad.value?.loadedBytes ?? 0
  if (!total) return 0
  return ring * (1 - Math.min(1, loaded / total))
})
const status = computed(() => {
  if (error.value) return error.value
  if (modelLoad.value) return modelLoad.value.label
  if (warming.value) return "Loading model"
  if (thinking.value) return mode.value === "generative" ? "The local model is choosing" : "Thinking"
  if (paused.value || count.value !== null) return ""
  if (winner.value) return ""
  return turn.value === you.value ? "Your turn" : "Opp's turn"
})

function showOutcome() {
  window.clearTimeout(reveal)
  if (winner.value) outcomeReady.value = true
}

watch(winner, (value) => {
  outcomeReady.value = false
  window.clearTimeout(reveal)
  if (!value) return
  reveal = window.setTimeout(showOutcome, 600)
  if (value === you.value) {
    youWins.value += 1
    oppLosses.value += 1
  } else {
    youLosses.value += 1
    oppWins.value += 1
  }
})

watch([game, mode, youWins, youLosses, oppWins, oppLosses], persist)

watch(
  mode,
  (value) => {
    if (value !== "generative") {
      modelLoad.value = null
      return
    }
    void preloadModel()
  },
  { immediate: true },
)

const pageTitle = "infinitictactoe"

watch(modelLoad, (value) => {
  if (!value) {
    document.title = pageTitle
    return
  }
  const loaded = formatMb(value.loadedBytes)
  const total = value.totalBytes ? formatMb(value.totalBytes) : ""
  const amount = total ? `${loaded}/${total} MB` : `${loaded} MB`
  const pct = total ? `${Math.min(99, Math.round((value.loadedBytes / value.totalBytes) * 100))}% · ` : ""
  document.title = `${pct}${amount} · ${pageTitle}`
})

function chooseMode(next: Mode) {
  if (next === "generative") pinModelStorage()
  mode.value = next
}

function onModel(report: ModelProgress) {
  if (mode.value !== "generative") return
  if (report.progress >= 1) {
    modelLoad.value = null
    warming.value = false
    modelCached.value = true
    return
  }
  if (modelCached.value || report.label === "Loading model") {
    warming.value = true
    modelLoad.value = null
    return
  }
  modelLoad.value = report
}

async function preloadModel() {
  pinModelStorage()
  modelCached.value = await localModelCached()
  if (localModelReady()) return
  warming.value = modelCached.value
  modelLoad.value = modelCached.value ? null : { progress: 0, loadedBytes: 0, totalBytes: 0, label: "Downloading model" }
  try {
    await loadLocalModel(onModel)
  } catch {
    modelCached.value = await localModelCached()
  } finally {
    if (mode.value === "generative") {
      modelLoad.value = null
      warming.value = false
    }
  }
}

function formatMb(bytes: number) {
  const value = bytes / (1024 * 1024)
  return value >= 100 ? Math.round(value).toString() : value.toFixed(1)
}

onMounted(() => {
  persist()
  if (winner.value) reveal = window.setTimeout(showOutcome, 600)
  if (readStatus(game.value) === "active" && readTurn(game.value) === "O") void reply()
  clock = window.setInterval(() => {
    now.value = Date.now()
    const deadline = readDeadline(game.value)
    if (readStatus(game.value) === "active" && turn.value === you.value && deadline !== null && now.value >= deadline) {
      const result = apply(game.value, { type: "timeout", playerId }, Date.now())
      if (!result.error) {
        game.value = result.game
        void reply()
      }
    }
  }, 200)
})

onUnmounted(() => {
  window.clearInterval(clock)
  window.clearTimeout(countTimer)
  document.title = pageTitle
})

function continueAi(saved: GameBlob): GameBlob {
  if (readStatus(saved) !== "active") return saved
  const now = Date.now()
  return {
    ...saved,
    players: readPlayers(saved).map((player) => ({ ...player, lastSeenAt: now })),
    paused: false,
    pauseRemainingMs: null,
    pauseReason: null,
    turnDeadline: now + TURN_LIMIT_MS,
  }
}

function persist() {
  saveResume({
    kind: "ai",
    mode: mode.value,
    game: game.value,
    youWins: youWins.value,
    youLosses: youLosses.value,
    oppWins: oppWins.value,
    oppLosses: oppLosses.value,
  })
}

function leave() {
  left.value = true
  window.clearTimeout(countTimer)
  count.value = null
  clearResume()
  void router.push({ name: "home" })
}

function makeGame(): GameBlob {
  return freshMatch(
    [
      { playerId, name: displayName.value, seat: "X", lastSeenAt: Date.now() },
      { playerId: "ai", name: "Local", seat: "O", lastSeenAt: Date.now() },
    ],
    { boardSize: 3 },
  )
}

function queueRound(resetScore: boolean) {
  if (count.value !== null) return
  if (resetScore) {
    youWins.value = 0
    youLosses.value = 0
    oppWins.value = 0
    oppLosses.value = 0
  }
  const beat = COUNTDOWN_MS / 2
  count.value = "Both ready"
  window.clearTimeout(countTimer)
  countTimer = window.setTimeout(() => {
    count.value = "Go"
    countTimer = window.setTimeout(() => {
      count.value = null
      game.value = makeGame()
      error.value = ""
    }, beat)
  }, beat)
}

function goAgain() {
  queueRound(false)
}

function newGame() {
  queueRound(true)
}

function resume() {
  const result = apply(game.value, { type: "resume", playerId }, Date.now())
  if (result.error) {
    error.value = result.error
    return
  }
  game.value = result.game
}

function forfeit() {
  if (readStatus(game.value) !== "active" || thinking.value) return
  const result = apply(game.value, { type: "forfeit", playerId }, Date.now())
  if (result.error) {
    error.value = result.error
    return
  }
  game.value = result.game
}

async function onPlace(x: number, y: number) {
  if (!interactive.value) return
  const placed = apply(game.value, { type: "place", x, y, playerId }, Date.now())
  if (placed.error) {
    error.value = placed.error
    return
  }
  error.value = ""
  game.value = placed.game
  void reply()
}

async function reply() {
  if (thinking.value || readStatus(game.value) === "finished" || readTurn(game.value) !== "O") return
  thinking.value = true
  try {
    const chosen =
      mode.value === "generative"
        ? await chooseGenerative(game.value, "O", "brief and competitive", onModel)
        : await chooseSearch(game.value, "O", mode.value)
    const legal = legalCells(game.value, "O")
    const pick = legal.some((cell) => cell.x === chosen.x && cell.y === chosen.y) ? chosen : legal[0]
    if (!pick) return
    const answered = apply(game.value, { type: "place", x: pick.x, y: pick.y, playerId: "ai" }, Date.now())
    if (!answered.error) {
      game.value = answered.game
    } else {
      error.value = answered.error
    }
  } finally {
    thinking.value = false
  }
}
</script>

<template>
  <main class="shell match">
    <ModelReady />
    <HelpButton />
    <header>
      <h1>Vs AI</h1>
    </header>
    <div class="segment" role="group" aria-label="Opponent">
      <button type="button" :aria-pressed="mode === 'easy'" @click="chooseMode('easy')">Easy</button>
      <button type="button" :aria-pressed="mode === 'hard'" @click="chooseMode('hard')">Hard</button>
      <button type="button" :aria-pressed="mode === 'generative'" @click="chooseMode('generative')">Generative</button>
    </div>
    <div
      v-if="modelLoad"
      class="model-load"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="Math.round((modelLoad.progress || 0) * 100)"
      :aria-label="modelLoad.label"
    >
      <p>
        <span class="model-load-amount">{{ loadedMb }} MB<span v-if="totalMb"> / {{ totalMb }} MB</span></span>
        {{ modelLoad.label }}
      </p>
      <div class="model-meter">
        <svg viewBox="0 0 36 36" :class="{ spin: !modelLoad.totalBytes }" aria-hidden="true">
          <circle class="track" cx="18" cy="18" r="15" />
          <circle
            class="bar"
            cx="18"
            cy="18"
            r="15"
            :stroke-dasharray="modelLoad.totalBytes ? ring : '22 72'"
            :stroke-dashoffset="modelLoad.totalBytes ? ringOffset : 0"
          />
        </svg>
        <strong>{{ loadedMb }}</strong>
      </div>
    </div>
    <div class="stage">
      <div class="board-frame">
        <BoardCanvas :game="game" :interactive="interactive" :preview="you" @place="onPlace" @settled="showOutcome" />
        <div v-if="paused" class="outcome pause">
          <p class="outcome-title">Paused</p>
          <p v-if="readPauseReason(game) === 'left'" class="lede">Player left</p>
          <div class="outcome-actions">
            <button type="button" class="cta" @click="resume">Continue</button>
          </div>
        </div>
        <div v-else-if="(winner && outcomeReady) || count !== null" class="outcome" :class="winner === you ? 'win' : 'loss'">
          <p :key="count ?? 'result'" class="outcome-title" :class="{ phrase: count === 'Both ready' }">{{ count ?? (winner === you ? "You win" : "You lose") }}</p>
          <div v-if="count === null" class="outcome-actions">
            <button type="button" class="cta" @click="goAgain">Go again</button>
            <button type="button" class="secondary" @click="newGame">New game</button>
            <button type="button" class="secondary" @click="leave">Leave match</button>
          </div>
        </div>
      </div>
      <aside class="side card stack">
        <TurnBar
          left-label="You"
          :left-symbol="you"
          right-label="Opp"
          :right-symbol="modelSeat"
          :status="status"
          :alert="!!error"
          :winner="outcomeReady ? winner : null"
          :seconds="seconds"
          :turn-seat="turnSeat"
          :wins="youWins"
          :losses="youLosses"
          :opp-wins="oppWins"
          :opp-losses="oppLosses"
          :turn="turnNumber"
        />
        <button type="button" class="secondary" :disabled="thinking || !!winner || readStatus(game) !== 'active'" @click="forfeitOpen = true">Forfeit</button>
      </aside>
    </div>
    <ForfeitDialog v-if="forfeitOpen" @close="forfeitOpen = false" @confirm="forfeitOpen = false; forfeit()" />
  </main>
</template>
