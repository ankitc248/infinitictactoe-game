<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import QRCode from "qrcode"
import BoardCanvas from "../components/BoardCanvas.vue"
import ForfeitDialog from "../components/ForfeitDialog.vue"
import LeaveDialog from "../components/LeaveDialog.vue"
import HelpButton from "../components/HelpButton.vue"
import TurnBar from "../components/TurnBar.vue"
import JoinCode from "../components/JoinCode.vue"
import { usePageLeaveWarning } from "../composables/usePageLeaveWarning"
import { usePlayer } from "../composables/usePlayer"
import { clearResume, clearResumeIfRoom, readResume, saveResume } from "../resume"
import { getClient, roomApi, type RoomSnapshot } from "../net/convexClient"
import { friendlyError } from "../net/friendlyError"
import { joinLink } from "../../shared/join"
import { AWAY_MS, COUNTDOWN_MS, TURN_LIMIT_MS } from "../../shared/rules/apply"
import { clockSkew, secondsLeft } from "../../shared/rules/clock"
import { playerById, readCountdownEndsAt, readDeadline, readForfeitSeat, readMarks, readPauseReason, readPauseRemaining, readPaused, readPlayers, readRematchReady, readStatus, readTurn, readWinner } from "../../shared/rules/read"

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
const leaveOpen = ref(false)
const codeOpen = ref(false)
const ended = ref(false)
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
let hadRoom = false
let announced = false
let released = false
const SCORE_KEY = "infinitictactoe.round-score"

const game = computed(() => room.value?.game ?? { status: "lobby", players: [], marks: [] })
const me = computed(() => playerById(game.value, playerId))
const status = computed(() => readStatus(game.value))
const winner = computed(() => readWinner(game.value))
const outcomeReady = ref(false)
let reveal = 0
const opponent = computed(() => readPlayers(game.value).find((player) => player.playerId !== playerId))
const away = computed(() => (opponent.value ? now.value - opponent.value.lastSeenAt > AWAY_MS : false))
const paused = computed(() => readPaused(game.value))
const held = computed(() => status.value === "active" && paused.value)
const readyIds = computed(() => readRematchReady(game.value))
const meReady = computed(() => !!me.value && readyIds.value.includes(playerId))
const oppReady = computed(() => !!opponent.value && readyIds.value.includes(opponent.value.playerId))
const count = computed(() => {
  const ends = readCountdownEndsAt(game.value)
  if (ends === null || status.value !== "finished") return null
  const left = ends - now.value
  return left > COUNTDOWN_MS / 2 ? "Both ready" : "Go"
})
const leaving = ref(false)
const inProgress = computed(
  () => !leaving.value && !ended.value && !!room.value && !!me.value && (status.value === "lobby" || status.value === "active"),
)
usePageLeaveWarning(inProgress)
const turnNumber = computed(() => {
  const played = readMarks(game.value).length
  return status.value === "finished" ? Math.max(1, played) : played + 1
})
const interactive = computed(
  () => status.value === "active" && !held.value && me.value?.seat === readTurn(game.value) && !pending.value,
)
const turnSeat = computed(() => (status.value === "active" && !winner.value ? readTurn(game.value) : null))
const seconds = computed(() => {
  if (status.value !== "active") return null
  if (paused.value) {
    const remaining = readPauseRemaining(game.value)
    if (remaining === null) return null
    return secondsLeft(now.value + remaining, now.value, TURN_LIMIT_MS)
  }
  const deadline = readDeadline(game.value)
  if (deadline === null) return null
  return secondsLeft(deadline, now.value, TURN_LIMIT_MS)
})
const headline = computed(() => {
  if (ended.value) return "Match ended"
  const staleWait = error.value === "Player has not joined yet" && opponent.value
  if (error.value && !staleWait) return error.value
  if (!room.value) return "Looking for the room"
  if (winner.value) {
    if (count.value) return ""
    if (meReady.value && !oppReady.value) return "Waiting for Opp"
    if (oppReady.value && !meReady.value) return "Opp is ready"
    if (game.value.endReason === "forfeit" && readForfeitSeat(game.value) !== me.value?.seat) return "Opp forfeited"
    return ""
  }
  if (held.value) return ""
  if (opponent.value && away.value) return "Player left"
  if (status.value === "lobby") {
    if (!opponent.value) return me.value?.seat === "X" ? "Player has not joined yet" : "Waiting for the host"
    return me.value?.seat === "X" ? "Both players ready" : "Both players ready. Waiting for the host to start"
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
  if (value) reveal = window.setTimeout(showOutcome, 600)
  if (!value || !me.value) {
    if (!value) scored = false
    persistRoom()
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
  persistRoom()
})

watch([room, ended], persistRoom)

onMounted(() => {
  clock = window.setInterval(() => {
    now.value = serverNow()
    void claimTimeout()
    void maybeBegin()
  }, 200)
  void follow(code.value)
})

onUnmounted(() => {
  stop?.()
  window.clearInterval(heart)
  window.clearInterval(clock)
  window.removeEventListener("keydown", closeCode)
})

function closeCode(event: KeyboardEvent) {
  if (event.key === "Escape") codeOpen.value = false
}

watch(codeOpen, (open) => {
  window.removeEventListener("keydown", closeCode)
  if (open) window.addEventListener("keydown", closeCode)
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
  hadRoom = false
  announced = false
  ended.value = false
  codeOpen.value = false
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
    if (!room.value) {
      if (hadRoom) {
        ended.value = true
        error.value = ""
      } else {
        error.value = "That room doesn't exist"
        clearResumeIfRoom(next)
      }
    } else {
      hadRoom = true
      ended.value = false
      if (error.value === "Player has not joined yet" && opponentJoined(room.value.game)) error.value = ""
      if (!announced && playerById(room.value.game, playerId)) {
        announced = true
        void pulse()
      }
    }
  })
  heart = window.setInterval(() => {
    void pulse()
    void syncClock()
  }, 10000)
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

async function leave() {
  pending.value = true
  released = true
  leaving.value = true
  try {
    await signal("leave")
    clearResume()
    await router.push({ name: "home" })
  } catch (err) {
    released = false
    leaving.value = false
    persistRoom()
    error.value = friendlyError(err, "Could not leave")
  } finally {
    pending.value = false
  }
}

function leaveEnded() {
  released = true
  leaving.value = true
  clearResume()
  void router.push({ name: "home" })
}

function pulse() {
  return signal("heartbeat").catch(() => undefined)
}

async function signal(kind: "heartbeat" | "leave") {
  const client = getClient()
  if (!client || !me.value) return
  await client.mutation(kind === "leave" ? roomApi.leave : roomApi.heartbeat, { code: code.value, playerId })
}

async function claimTimeout() {
  const deadline = readDeadline(game.value)
  if (held.value || timeoutPending || status.value !== "active" || deadline === null || serverNow() < deadline) return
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

function persistRoom() {
  if (released) return
  if (ended.value) {
    clearResumeIfRoom(code.value)
    return
  }
  if (!room.value || !me.value) return
  saveResume({
    kind: "room",
    code: code.value,
    youWins: youWins.value,
    youLosses: youLosses.value,
    oppWins: oppWins.value,
    oppLosses: oppLosses.value,
    scored,
  })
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
  const session = readSessionScore(roomCode)
  const saved = readResume()
  const resume = saved?.kind === "room" && saved.code === roomCode ? saved : null
  const source = session ?? (resume
    ? { wins: resume.youWins, losses: resume.youLosses, oppWins: resume.oppWins, oppLosses: resume.oppLosses, scored: resume.scored }
    : null)
  if (!source) return
  youWins.value = source.wins ?? 0
  youLosses.value = source.losses ?? 0
  oppWins.value = source.oppWins ?? 0
  oppLosses.value = source.oppLosses ?? 0
  scored = source.scored === true
}

function readSessionScore(roomCode: string) {
  const raw = sessionStorage.getItem(SCORE_KEY)
  if (!raw) return null
  try {
    const saved = JSON.parse(raw) as {
      code?: string
      wins?: number
      losses?: number
      oppWins?: number
      oppLosses?: number
      scored?: boolean
    }
    if (saved.code !== roomCode) return null
    return saved
  } catch {
    sessionStorage.removeItem(SCORE_KEY)
    return null
  }
}

let kicked: number | null = null

async function resume() {
  const client = getClient()
  if (!client) return
  pending.value = true
  try {
    await client.mutation(roomApi.resume, { code: code.value, playerId })
  } catch (err) {
    error.value = friendlyError(err, "Could not continue")
  } finally {
    pending.value = false
  }
}

async function maybeBegin() {
  const ends = readCountdownEndsAt(game.value)
  if (ends === null || status.value !== "finished" || serverNow() < ends || kicked === ends) return
  const client = getClient()
  if (!client) return
  kicked = ends
  try {
    await client.mutation(roomApi.beginRound, { code: code.value, playerId })
  } catch (err) {
    kicked = null
    error.value = friendlyError(err, "Could not start the next round")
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
  persistRoom()
  await rematch(false)
}

async function rematch(keepScore: boolean) {
  const client = getClient()
  if (!client) return
  pending.value = true
  try {
    await client.mutation(roomApi.rematch, { code: code.value, playerId })
    if (keepScore) saveScore(code.value)
  } catch (err) {
    error.value = friendlyError(err, "Could not rematch")
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="shell match">
    <button v-if="!ended && room && status !== 'lobby' && me?.seat === 'X'" type="button" class="help code-link" aria-label="Room code" @click="codeOpen = true">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="7" width="14" height="10" rx="2" />
        <path d="M8 12h8" />
      </svg>
    </button>
    <HelpButton />
    <div class="stage">
      <div v-if="ended" class="card stack">
        <p class="lede">This match has ended.</p>
        <button type="button" class="secondary" @click="leaveEnded">Leave match</button>
      </div>
      <div v-else-if="room && status !== 'lobby'" class="board-frame">
        <BoardCanvas :game="game" :interactive="interactive" :preview="me?.seat ?? null" @place="onPlace" @settled="showOutcome" />
        <div v-if="held" class="outcome pause">
          <p class="outcome-title">Paused</p>
          <p v-if="readPauseReason(game) === 'left'" class="lede">Player left</p>
          <div class="outcome-actions">
            <button type="button" class="cta" :disabled="pending" @click="resume">Continue</button>
          </div>
        </div>
        <div v-else-if="winner && outcomeReady" class="outcome" :class="winner === me?.seat ? 'win' : 'loss'">
          <p :key="count ?? 'result'" class="outcome-title" :class="{ phrase: count === 'Both ready' }">{{ count ?? (winner === me?.seat ? "You win" : "You lose") }}</p>
          <p v-if="!count && game.endReason === 'forfeit' && readForfeitSeat(game) !== me?.seat" class="lede">Opp forfeited</p>
          <p v-else-if="!count && meReady && !oppReady" class="lede">Waiting for Opp</p>
          <p v-else-if="!count && oppReady && !meReady" class="lede">Opp is ready</p>
          <div v-if="!count" class="outcome-actions">
            <button type="button" class="cta" :disabled="pending || meReady" @click="goAgain">Go again</button>
            <button type="button" class="secondary" :disabled="pending || meReady" @click="newGame">New game</button>
            <button type="button" class="secondary" :disabled="pending" @click="leaveOpen = true">Leave match</button>
          </div>
        </div>
      </div>
      <section v-else-if="room && status === 'lobby' && me?.seat === 'X'" class="card">
        <JoinCode :code="code" :qr="qr" />
      </section>
      <section v-else-if="room && status === 'lobby'" class="card">
        <p class="lede">{{ opponent ? "Waiting for the host to start" : "Waiting for the host" }}</p>
      </section>
      <div v-else class="board-frame" aria-hidden="true">
        <div class="board-wrap bone" />
      </div>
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
          :loading="!room && !error && !ended"
          :wins="youWins"
          :losses="youLosses"
          :opp-wins="oppWins"
          :opp-losses="oppLosses"
          :turn="!room || status === 'lobby' ? null : turnNumber"
        />
        <button v-if="!ended && status !== 'lobby'" type="button" class="secondary" :disabled="pending || paused || status !== 'active'" @click="forfeitOpen = true">Forfeit</button>
        <button v-if="!ended && status === 'lobby' && me?.seat === 'X'" type="button" class="cta" :disabled="pending || !opponent" @click="start">Start</button>
        <div v-else-if="!ended && status === 'lobby' && !room && !error" class="bone bone-button" aria-hidden="true" />
        <button v-if="!ended && (me || status !== 'lobby')" type="button" class="secondary" :disabled="pending" @click="leaveOpen = true">Leave match</button>
      </aside>
    </div>
    <div v-if="codeOpen && room && me?.seat === 'X'" class="backdrop" @click.self="codeOpen = false">
      <section class="dialog" role="dialog" aria-modal="true" aria-label="Room code">
        <JoinCode :code="code" :qr="qr" />
        <button class="secondary" type="button" @click="codeOpen = false">Close</button>
      </section>
    </div>
    <ForfeitDialog v-if="forfeitOpen" @close="forfeitOpen = false" @confirm="forfeitOpen = false; forfeit()" />
    <LeaveDialog v-if="leaveOpen" @close="leaveOpen = false" @confirm="leaveOpen = false; leave()" />
  </main>
</template>
