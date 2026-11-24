<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import QRCode from "qrcode"
import BoardCanvas from "../components/BoardCanvas.vue"
import JoinCode from "../components/JoinCode.vue"
import { usePlayer } from "../composables/usePlayer"
import { getClient, roomApi, type RoomSnapshot } from "../net/convexClient"
import { playerById, readPlayers, readStatus, readTurn, readWinner } from "../../shared/rules/read"

const props = defineProps<{ joining: boolean }>()
const route = useRoute()
const router = useRouter()
const { playerId, displayName } = usePlayer()

const room = ref<RoomSnapshot>(null)
const error = ref("")
const qr = ref("")
const pending = ref(false)
const now = ref(Date.now())
const code = computed(() => String(route.params.code ?? ""))

let stop: (() => void) | null = null
let heart = 0
let clock = 0
let joined = false

const game = computed(() => room.value?.game ?? { status: "lobby", players: [], marks: [] })
const me = computed(() => playerById(game.value, playerId))
const status = computed(() => readStatus(game.value))
const winner = computed(() => readWinner(game.value))
const opponent = computed(() => readPlayers(game.value).find((player) => player.playerId !== playerId))
const away = computed(() => (opponent.value ? now.value - opponent.value.lastSeenAt > 45_000 : false))
const interactive = computed(
  () => status.value === "active" && me.value?.seat === readTurn(game.value) && !pending.value,
)
const headline = computed(() => {
  if (!room.value && !error.value) return "Looking for the room"
  if (winner.value) return `${winner.value} wins`
  if (status.value === "lobby") return me.value?.seat === "X" ? "Waiting for the other player" : "Waiting for the host"
  if (away.value) return "Opponent is away"
  return me.value?.seat === readTurn(game.value) ? "Your turn" : "Opponent's turn"
})

onMounted(() => {
  clock = window.setInterval(() => {
    now.value = Date.now()
  }, 5000)
  void follow(code.value)
})

onUnmounted(() => {
  stop?.()
  window.clearInterval(heart)
  window.clearInterval(clock)
})

watch(code, (value) => {
  void follow(value)
})

async function follow(next: string) {
  stop?.()
  window.clearInterval(heart)
  room.value = null
  qr.value = ""
  const client = getClient()
  if (!client) {
    error.value = "Add VITE_CONVEX_URL to enable online rooms."
    return
  }
  if (props.joining && !joined) {
    joined = true
    try {
      await client.mutation(roomApi.join, { code: next, playerId, name: displayName.value })
      await router.replace({ name: "room", params: { code: next } })
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Could not join"
      return
    }
  }
  stop = client.onUpdate(roomApi.getByCode, { code: next }, (value) => {
    room.value = (value as RoomSnapshot) ?? null
    if (!room.value) error.value = "Room not found"
  })
  heart = window.setInterval(() => {
    void client.mutation(roomApi.heartbeat, { code: next, playerId }).catch(() => undefined)
  }, 20000)
  qr.value = await QRCode.toDataURL(`${location.origin}${location.pathname}#/join/${next}`, { margin: 1, width: 320 })
}

async function start() {
  const client = getClient()
  if (!client) return
  pending.value = true
  try {
    await client.mutation(roomApi.start, { code: code.value, playerId })
    error.value = ""
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Could not start"
  } finally {
    pending.value = false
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
    error.value = err instanceof Error ? err.message : "That move was rejected"
  } finally {
    pending.value = false
  }
}

async function rematch() {
  const client = getClient()
  if (!client) return
  pending.value = true
  try {
    const next = await client.mutation(roomApi.rematch, { code: code.value, playerId })
    await router.push({ name: "room", params: { code: next.code } })
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Could not rematch"
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <main class="shell match">
    <header class="row" style="justify-content: space-between">
      <div>
        <p class="eyebrow">Online</p>
        <h1 style="font-size: clamp(2rem, 5vw, 3rem)">{{ headline }}</h1>
      </div>
      <button class="secondary" type="button" @click="router.push({ name: 'home' })">Home</button>
    </header>
    <div class="stage">
      <BoardCanvas v-if="status !== 'lobby'" :game="game" :interactive="interactive" @place="onPlace" />
      <section v-else class="card">
        <JoinCode :code="code" :qr="qr" />
      </section>
      <aside class="side card stack">
        <p v-if="me" class="ages"><span class="dot" :class="me.seat === 'X' ? 'x' : 'o'"></span> You are {{ me.seat }}, {{ me.name }}</p>
        <p v-if="opponent" class="ages"><span class="dot" :class="opponent.seat === 'X' ? 'x' : 'o'"></span> {{ opponent.name }} is {{ opponent.seat }}</p>
        <p class="ages"><span class="dot old"></span> Age 1 fades on that player's next turn</p>
        <p v-if="error" class="error">{{ error }}</p>
        <button v-if="status === 'lobby' && me?.seat === 'X'" type="button" :disabled="pending" @click="start">Start</button>
        <button v-if="winner" type="button" :disabled="pending" @click="rematch">Rematch</button>
      </aside>
    </div>
  </main>
</template>
