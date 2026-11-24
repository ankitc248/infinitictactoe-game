<script setup lang="ts">
import { computed, ref } from "vue"
import { useRouter } from "vue-router"
import BoardCanvas from "../components/BoardCanvas.vue"
import { usePlayer } from "../composables/usePlayer"
import { chooseGenerative, chooseSearch } from "../ai/engine"
import { apply, freshMatch } from "../../shared/rules/apply"
import { playerById, readStatus, readTurn, readWinner, type GameBlob } from "../../shared/rules/read"

type Mode = "easy" | "hard" | "generative"

const router = useRouter()
const { playerId, displayName } = usePlayer()
const mode = ref<Mode>("hard")
const game = ref<GameBlob>(makeGame())
const thinking = ref(false)
const remark = ref("")
const progress = ref("")
const error = ref("")

const you = computed(() => playerById(game.value, playerId)?.seat ?? "X")
const turn = computed(() => readTurn(game.value))
const winner = computed(() => readWinner(game.value))
const interactive = computed(() => readStatus(game.value) === "active" && turn.value === you.value && !thinking.value)

const status = computed(() => {
  if (progress.value) return progress.value
  if (winner.value) return `${winner.value} wins`
  if (thinking.value) return mode.value === "generative" ? "The local model is choosing" : "Thinking"
  return turn.value === you.value ? "Your turn" : "Opponent's turn"
})

function makeGame(): GameBlob {
  return freshMatch([
    { playerId, name: displayName.value, seat: "X", lastSeenAt: Date.now() },
    { playerId: "ai", name: "Local", seat: "O", lastSeenAt: Date.now() },
  ])
}

function reset() {
  game.value = makeGame()
  remark.value = ""
  error.value = ""
  progress.value = ""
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
    let reply = apply(game.value, { type: "place", x: chosen.x, y: chosen.y, playerId: "ai" }, Date.now())
    if (reply.error) {
      const backup = await chooseSearch(game.value, "O", "hard")
      reply = apply(game.value, { type: "place", x: backup.x, y: backup.y, playerId: "ai" }, Date.now())
    }
    if (!reply.error) {
      game.value = reply.game
      remark.value = chosen.line ?? ""
    }
  } finally {
    thinking.value = false
    progress.value = ""
  }
}
</script>

<template>
  <main class="shell match">
    <header class="row" style="justify-content: space-between">
      <div>
        <p class="eyebrow">Solo</p>
        <h1 style="font-size: clamp(2rem, 5vw, 3rem)">Vs AI</h1>
      </div>
      <button class="secondary" type="button" @click="router.push({ name: 'home' })">Home</button>
    </header>
    <div class="segment" role="group" aria-label="Opponent">
      <button type="button" :aria-pressed="mode === 'easy'" @click="mode = 'easy'">Easy</button>
      <button type="button" :aria-pressed="mode === 'hard'" @click="mode = 'hard'">Hard</button>
      <button type="button" :aria-pressed="mode === 'generative'" @click="mode = 'generative'">Generative</button>
    </div>
    <p class="status">{{ status }}</p>
    <p v-if="mode === 'generative'" class="hint">
      Generative uses a small model stored on this device. The first game downloads it. If it cannot answer, Hard plays the turn.
    </p>
    <div class="stage">
      <BoardCanvas :game="game" :interactive="interactive" @place="onPlace" />
      <aside class="side card stack">
        <p class="ages"><span class="dot x"></span> You are X</p>
        <p class="ages"><span class="dot o"></span> Model is O</p>
        <p class="ages"><span class="dot old"></span> Age 1 fades on the next turn</p>
        <p v-if="remark" class="lede">“{{ remark }}”</p>
        <p v-if="error" class="error">{{ error }}</p>
        <button type="button" class="secondary" @click="reset">New game</button>
      </aside>
    </div>
  </main>
</template>
