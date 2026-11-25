<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue"
import { useRouter } from "vue-router"
import BoardCanvas from "../components/BoardCanvas.vue"
import TurnBar from "../components/TurnBar.vue"
import { usePlayer } from "../composables/usePlayer"
import { chooseGenerative, chooseSearch } from "../ai/engine"
import { legalCells } from "../../shared/ai/search"
import { apply, freshMatch } from "../../shared/rules/apply"
import { playerById, readDeadline, readMarks, readStatus, readTurn, readWinner, type GameBlob } from "../../shared/rules/read"

type Mode = "easy" | "hard" | "generative"

const router = useRouter()
const { playerId, displayName } = usePlayer()
const mode = ref<Mode>("hard")
const game = ref<GameBlob>(makeGame())
const thinking = ref(false)
const remark = ref("")
const progress = ref("")
const error = ref("")
const now = ref(Date.now())
let clock = 0

const you = computed(() => playerById(game.value, playerId)?.seat ?? "X")
const turn = computed(() => readTurn(game.value))
const winner = computed(() => readWinner(game.value))
const interactive = computed(() => readStatus(game.value) === "active" && turn.value === you.value && !thinking.value)

const modelSeat = computed(() => (you.value === "X" ? "O" : "X") as "X" | "O")
const turnNumber = computed(() => {
  const played = readMarks(game.value).length
  return readStatus(game.value) === "finished" ? Math.max(1, played) : played + 1
})
const seconds = computed(() => {
  if (readStatus(game.value) !== "active" || turn.value !== you.value) return null
  const deadline = readDeadline(game.value)
  if (deadline === null) return null
  return Math.max(0, Math.ceil((deadline - now.value) / 1000))
})
const status = computed(() => {
  if (progress.value) return progress.value
  if (thinking.value) return mode.value === "generative" ? "The local model is choosing" : "Thinking"
  if (winner.value) return ""
  return turn.value === you.value ? "Your turn" : "Opp's turn"
})

onMounted(() => {
  clock = window.setInterval(() => {
    now.value = Date.now()
    if (seconds.value === 0) {
      const result = apply(game.value, { type: "timeout", playerId }, Date.now())
      if (!result.error) game.value = result.game
    }
  }, 200)
})

onUnmounted(() => window.clearInterval(clock))

function makeGame(): GameBlob {
  return freshMatch(
    [
      { playerId, name: displayName.value, seat: "X", lastSeenAt: Date.now() },
      { playerId: "ai", name: "Local", seat: "O", lastSeenAt: Date.now() },
    ],
    { boardSize: 3 },
  )
}

function reset() {
  game.value = makeGame()
  remark.value = ""
  error.value = ""
  progress.value = ""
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
  if (readStatus(game.value) === "finished" || readTurn(game.value) !== "O") return
  thinking.value = true
  try {
    const chosen =
      mode.value === "generative"
        ? await chooseGenerative(game.value, "O", "brief and competitive", (report) => {
            progress.value = report.progress >= 1 ? "" : `Downloading model ${Math.round(report.progress * 100)}%`
          })
        : await chooseSearch(game.value, "O", mode.value)
    const legal = legalCells(game.value, "O")
    const pick = legal.some((cell) => cell.x === chosen.x && cell.y === chosen.y) ? chosen : legal[0]
    if (!pick) return
    const reply = apply(game.value, { type: "place", x: pick.x, y: pick.y, playerId: "ai" }, Date.now())
    if (!reply.error) {
      game.value = reply.game
      remark.value = chosen.line ?? ""
    } else {
      error.value = reply.error
    }
  } finally {
    thinking.value = false
    progress.value = ""
  }
}
</script>

<template>
  <main class="shell match">
    <header>
      <h1>Vs AI</h1>
    </header>
    <div class="segment" role="group" aria-label="Opponent">
      <button type="button" :aria-pressed="mode === 'easy'" @click="mode = 'easy'">Easy</button>
      <button type="button" :aria-pressed="mode === 'hard'" @click="mode = 'hard'">Hard</button>
      <button type="button" :aria-pressed="mode === 'generative'" @click="mode = 'generative'">Generative</button>
    </div>
    <TurnBar
      left-label="You"
      :left-symbol="you"
      right-label="Opp"
      :right-symbol="modelSeat"
      :status="status"
      :winner="winner"
      :seconds="seconds"
    />
    <p v-if="mode === 'generative'" class="hint">
      Downloading model
    </p>
    <div class="stage">
      <div class="board-frame">
        <BoardCanvas :game="game" :interactive="interactive" :preview="you" @place="onPlace" />
        <div v-if="winner" class="outcome" :class="winner === you ? 'win' : 'loss'">
          <p class="outcome-title">{{ winner === you ? "You win" : "You lose" }}</p>
          <div class="outcome-actions">
            <button type="button" class="cta" @click="reset">New game</button>
            <button type="button" class="secondary" @click="router.push({ name: 'home' })">Home</button>
          </div>
        </div>
      </div>
      <aside class="side card stack">
        <p class="turn-count">Turn {{ turnNumber }}</p>
        <button v-if="!winner" type="button" class="secondary" :disabled="thinking" @click="forfeit">Forfeit</button>
        <p v-if="remark" class="lede">“{{ remark }}”</p>
        <p v-if="error" class="error">{{ error }}</p>
      </aside>
    </div>
  </main>
</template>
