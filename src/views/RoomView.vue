<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import QRCode from "qrcode"
import BoardCanvas from "../components/BoardCanvas.vue"
import ForfeitDialog from "../components/ForfeitDialog.vue"
import HelpButton from "../components/HelpButton.vue"
import TurnBar from "../components/TurnBar.vue"
import JoinCode from "../components/JoinCode.vue"
import { usePlayer } from "../composables/usePlayer"
import { getClient, roomApi, type RoomSnapshot } from "../net/convexClient"
import { friendlyError } from "../net/friendlyError"
import { joinLink } from "../../shared/join"
import { TURN_LIMIT_MS } from "../../shared/rules/apply"
import { clockSkew, secondsLeft } from "../../shared/rules/clock"
import { playerById, readDeadline, readMarks, readPlayers, readStatus, readTurn, readWinner } from "../../shared/rules/read"

const props = defineProps<{ joining: boolean }>()
const route = useRoute()
const router = useRouter()
const { playerId, displayName } = usePlayer()

const room = ref<RoomSnapshot>(null)
const error = ref("")
const youWins = ref(0)
const youLosses = ref(0)
const oppWins = ref(0)
const oppLosses = ref(0)
const qr = ref("")
const pending = ref(false)
const forfeitOpen = ref(false)
const now = ref(Date.now())
const skew = ref(0)
const code = computed(() => String(route.params.code ?? ""))

let stop: (() => void) | null = null
let heart = 0
let clock = 0
let joined = false
let timeoutPending = false
let clockSynced = false
let clockGeneration = 0
let scored = false
const SCORE_KEY = "infinitictactoe.round-score"

const game = computed(() => room.value?.game ?? { status: "lobby", players: [], marks: [] })
const me = computed(() => playerById(game.value, playerId))
const status = computed(() => readStatus(game.value))
const winner = computed(() => readWinner(game.value))
const outcomeReady = ref(false)
let reveal = 0
const opponent = computed(() => readPlayers(game.value).find((player) => player.playerId !== playerId))
const away = computed(() => (opponent.value ? now.value - opponent.value.lastSeenAt > 45_000 : false))
const turnNumber = computed(() => {
  const played = readMarks(game.value).length
  return status.value === "finished" ? Math.max(1, played) : played + 1
})
const interactive = computed(
  () => status.value === "active" && me.value?.seat === readTurn(game.value) && !pending.value,
)
const turnSeat = computed(() => (status.value === "active" && !winner.value ? readTurn(game.value) : null))
const seconds = computed(() => {
  if (status.value !== "active") return null
  const deadline = readDeadline(game.value)
  if (deadline === null) return null
  return secondsLeft(deadline, now.value, TURN_LIMIT_MS)
})
const headline = computed(() => {
  const staleWait = error.value === "Player has not joined yet" && opponent.value
  if (error.value && !staleWait) return error.value
  if (!room.value) return "Looking for the room"
  if (winner.value) return ""
  if (opponent.value && away.value) return "Player left"
  if (status.value === "lobby") {
    if (!opponent.value) return me.value?.seat === "X" ? "Player has not joined yet" : "Waiting for the host"
    return "Both players ready"
  }
  return me.value?.seat === readTurn(game.value) ? "Your turn" : "Opp's turn"
})

restoreScore(code.value)

function showOutcome() {
  window.clearTimeout(reveal)
  if (winner.value) outcomeReady.value = true
}

watch(winner, (value) => {
  outcomeReady.value = false
  window.clearTimeout(reveal)
  if (value) reveal = window.setTimeout(showOutcome, 1200)
  if (!value || !me.value) {
    if (!value) scored = false
    return
  }
  if (scored) return
  scored = true
  if (value === me.value.seat) {
    youWins.value += 1
    oppLosses.value += 1
  } else {
    youLosses.value += 1
    oppWins.value += 1
  }
  saveScore(code.value)
})

onMounted(() => {
  clock = window.setInterval(() => {
    now.value = serverNow()
    void claimTimeout()
  }, 200)
  void follow(code.value)
})

onUnmounted(() => {
  stop?.()
  window.clearInterval(heart)
  window.clearInterval(clock)
})

watch(code, (value) => {
  restoreScore(value)
  void follow(value)
})

function serverNow() {
  return Date.now() + skew.value
}

async function syncClock() {
  const client = getClient()
  if (!client) return
  const generation = ++clockGeneration
  const sent = Date.now()
  try {
    const server = Number(await client.mutation(roomApi.clock, {}))
    const received = Date.now()
    if (generation !== clockGeneration || !Number.isFinite(server)) return
    skew.value = clockSkew(sent, server, received)
    clockSynced = true
    now.value = serverNow()
  } catch {
    // Keep the last offset. The room snapshot can still seed one.
  }
}

async function follow(next: string) {
  stop?.()
  window.clearInterval(heart)
  room.value = null
  qr.value = ""
  skew.value = 0
  clockSynced = false
  const client = getClient()
  if (!client) {
    error.value = "Add VITE_CONVEX_URL to enable online rooms."
    return
  }
  void syncClock()
  if (props.joining && !joined) {
    joined = true
    try {
      await client.mutation(roomApi.join, { code: next, playerId, name: displayName.value })
      await router.replace({ name: "room", params: { code: next } })
    } catch (err) {
      error.value = friendlyError(err, "Could not join")
      return
    }
  }
  stop = client.onUpdate(roomApi.getByCode, { code: next }, (value) => {
    const snapshot = (value as RoomSnapshot) ?? null
    room.value = snapshot
    if (!clockSynced && snapshot && typeof snapshot.serverNow === "number") {
      skew.value = snapshot.serverNow - Date.now()
      now.value = serverNow()
    }
    if (!room.value) error.value = "That room doesn't exist"
    else if (error.value === "Player has not joined yet" && opponentJoined(room.value.game)) error.value = ""
  })
  heart = window.setInterval(() => {
    void client.mutation(roomApi.heartbeat, { code: next, playerId }).catch(() => undefined)
    void syncClock()
  }, 20000)
  qr.value = await QRCode.toDataURL(joinLink(next), { margin: 1, width: 320 })
}

async function start() {
  if (!opponent.value) {
    error.value = "Player has not joined yet"
    return
  }
  const client = getClient()
  if (!client) return
  pending.value = true
  try {
    await client.mutation(roomApi.start, { code: code.value, playerId })
    error.value = ""
  } catch (err) {
    const message = friendlyError(err, "Could not start")
    if (message !== "This match already started") error.value = message
  } finally {
    pending.value = false
  }
}

function opponentJoined(blob: Record<string, unknown>) {
  return readPlayers(blob).some((player) => player.playerId !== playerId)
}

async function claimTimeout() {
  const deadline = readDeadline(game.value)
  if (timeoutPending || status.value !== "active" || deadline === null || serverNow() < deadline) return
  const client = getClient()
  if (!client || !me.value) return
  timeoutPending = true
  try {
    await client.mutation(roomApi.timeout, { code: code.value, playerId })
  } catch (err) {
    const message = friendlyError(err, "")
    if (message && message !== "There's still time" && message !== "This match isn't active") error.value = message
  } finally {
    timeoutPending = false
  }
}

async function onPlace(x: number, y: number) {
  const client = getClient()
  if (!client || !interactive.value) return
  pending.value = true
  try {
    await client.mutation(roomApi.place, { code: code.value, playerId, x, y })
    error.value = ""
  } catch (err) {
    error.value = friendlyError(err, "That move was rejected")
  } finally {
    pending.value = false
  }
}

async function forfeit() {
  const client = getClient()
  if (!client || status.value !== "active") return
  pending.value = true
  try {
    await client.mutation(roomApi.forfeit, { code: code.value, playerId })
    error.value = ""
  } catch (err) {
    error.value = friendlyError(err, "Could not forfeit")
  } finally {
    pending.value = false
  }
}

function saveScore(roomCode: string) {
  sessionStorage.setItem(
    SCORE_KEY,
    JSON.stringify({
      code: roomCode,
      wins: youWins.value,
      losses: youLosses.value,
      oppWins: oppWins.value,
      oppLosses: oppLosses.value,
      scored,
    }),
  )
}

function restoreScore(roomCode: string) {
  scored = false
  youWins.value = 0
  youLosses.value = 0
  oppWins.value = 0
  oppLosses.value = 0
  const raw = sessionStorage.getItem(SCORE_KEY)
  if (!raw) return
  try {
    const saved = JSON.parse(raw) as {
      code?: string
      wins?: number
      losses?: number
      oppWins?: number
      oppLosses?: number
      scored?: boolean
    }
    if (saved.code !== roomCode) return
    youWins.value = saved.wins ?? 0
    youLosses.value = saved.losses ?? 0
    oppWins.value = saved.oppWins ?? 0
    oppLosses.value = saved.oppLosses ?? 0
    scored = saved.scored === true
  } catch {
    sessionStorage.removeItem(SCORE_KEY)
  }
}

async function goAgain() {
  saveScore(code.value)
  await rematch(true)
}

async function newGame() {
  sessionStorage.removeItem(SCORE_KEY)
  youWins.value = 0
  youLosses.value = 0
  oppWins.value = 0
  oppLosses.value = 0
  scored = false
  await rematch(false)
}

async function rematch(keepScore: boolean) {
  const client = getClient()
  if (!client) return
  pending.value = true
  try {
    const next = await client.mutation(roomApi.rematch, { code: code.value, playerId })
    if (keepScore) saveScore(next.code)
    await router.push({ name: "room", params: { code: next.code } })
  } catch (err) {
    error.value = friendlyError(err, "Could not rematch")
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="shell match">
    <HelpButton />
    <div class="stage">
      <div v-if="status !== 'lobby'" class="board-frame">
        <BoardCanvas :game="game" :interactive="interactive" :preview="me?.seat ?? null" @place="onPlace" @settled="showOutcome" />
        <div v-if="winner && outcomeReady" class="outcome" :class="winner === me?.seat ? 'win' : 'loss'">
          <p class="outcome-title">{{ winner === me?.seat ? "You win" : "You lose" }}</p>
          <div class="outcome-actions">
            <button type="button" class="cta" :disabled="pending" @click="goAgain">Go again</button>
            <button type="button" class="secondary" :disabled="pending" @click="newGame">New game</button>
            <button type="button" class="secondary" @click="router.push({ name: 'home' })">Home</button>
          </div>
        </div>
      </div>
      <section v-else class="card">
        <JoinCode :code="code" :qr="qr" />
      </section>
      <aside class="side card stack">
        <TurnBar
          left-label="You"
          :left-symbol="me?.seat ?? null"
          right-label="Opp"
          :right-symbol="opponent?.seat ?? null"
          :status="headline"
          :alert="!!error"
          :winner="outcomeReady ? winner : null"
          :seconds="seconds"
          :turn-seat="turnSeat"
          :loading="!room && !error"
          :wins="youWins"
          :losses="youLosses"
          :opp-wins="oppWins"
          :opp-losses="oppLosses"
          :turn="status === 'lobby' ? null : turnNumber"
        />
        <button v-if="status !== 'lobby'" type="button" class="secondary" :disabled="pending || status !== 'active'" @click="forfeitOpen = true">Forfeit</button>
        <button v-if="status === 'lobby' && me?.seat === 'X'" type="button" class="cta" :disabled="pending || !opponent" @click="start">Start</button>
        <div v-else-if="status === 'lobby' && !room && !error" class="bone bone-button" aria-hidden="true" />
        <button v-if="status === 'lobby'" type="button" class="secondary" @click="router.push({ name: 'home' })">Home</button>
      </aside>
    </div>
    <ForfeitDialog v-if="forfeitOpen" @close="forfeitOpen = false" @confirm="forfeitOpen = false; forfeit()" />
  </main>
</template>
