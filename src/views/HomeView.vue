<script setup lang="ts">
import { ref } from "vue"
import { useRouter } from "vue-router"
import JoinDialog from "../components/JoinDialog.vue"
import RulesDialog from "../components/RulesDialog.vue"
import { useInstall } from "../composables/useInstall"
import { usePlayer } from "../composables/usePlayer"
import { convexUrl, getClient, roomApi } from "../net/convexClient"
import { friendlyError } from "../net/friendlyError"
import { markGeometry } from "../markSize"

const ink = markGeometry(9, 5)
function xArm(cx: number, cy: number) {
  const x0 = cx - ink.half
  const y0 = cy - ink.half
  const x1 = cx + ink.half
  const y1 = cy + ink.half
  return `M${x0} ${y0}L${x1} ${y1}M${x1} ${y0}L${x0} ${y1}`
}

const router = useRouter()
const { playerId, displayName } = usePlayer()
const { canInstall, install } = useInstall()
const error = ref("")
const busy = ref(false)
const joinOpen = ref(false)
const rulesOpen = ref(false)

function playAi() {
  router.push({ name: "ai" })
}

async function createRoom() {
  error.value = ""
  const client = getClient()
  if (!client || !convexUrl()) {
    error.value = "Online matches need VITE_CONVEX_URL. Solo play works without it."
    return
  }
  busy.value = true
  try {
    const created = await client.mutation(roomApi.create, { playerId, name: displayName.value })
    await router.push({ name: "room", params: { code: created.code } })
  } catch (err) {
    error.value = friendlyError(err, "Could not host a match")
  } finally {
    busy.value = false
  }
}

function openJoin() {
  error.value = ""
  joinOpen.value = true
}

function joinRoom(code: string) {
  const digits = code.replace(/\D/g, "").slice(0, 6)
  if (digits.length !== 6) {
    error.value = "Enter the 6-digit code."
    return
  }
  if (!convexUrl()) {
    error.value = "Online matches need VITE_CONVEX_URL. Solo play works without it."
    return
  }
  router.push({ name: "join", params: { code: digits } })
}
</script>

<template>
  <main class="shell home">
    <header>
      <div class="infinity" aria-hidden="true">
        <div class="infinity-spin">
          <svg viewBox="0 0 200 100">
            <path class="loop" d="M100 50C74 14 20 18 16 50C20 82 74 86 100 50C126 14 180 18 184 50C180 82 126 86 100 50Z" />
            <path class="mark x" :d="xArm(55, 50)" />
            <circle class="mark o" cx="145" cy="50" :r="ink.radius" />
          </svg>
          <svg class="depth" viewBox="0 0 200 100">
            <path class="loop" d="M100 50C74 14 20 18 16 50C20 82 74 86 100 50C126 14 180 18 184 50C180 82 126 86 100 50Z" />
            <path class="mark x" :d="xArm(55, 50)" />
            <circle class="mark o" cx="145" cy="50" :r="ink.radius" />
          </svg>
        </div>
      </div>
      <p class="eyebrow">Three marks, then the oldest fades</p>
      <h1>infinitictactoe</h1>
    </header>
    <div class="stack">
      <button type="button" class="cta" @click="playAi">Play vs AI</button>
      <button type="button" class="secondary" :disabled="busy" @click="createRoom">Play vs Player (host a match)</button>
      <button type="button" class="secondary" @click="openJoin">Join match</button>
      <button type="button" class="secondary" @click="rulesOpen = true">How to play</button>
    </div>
    <p v-if="error && !joinOpen" class="error">{{ error }}</p>
    <button v-if="canInstall" type="button" class="secondary" @click="install">Add to Home Screen</button>
    <JoinDialog v-if="joinOpen" :error="error" @close="joinOpen = false" @submit="joinRoom" />
    <RulesDialog v-if="rulesOpen" @close="rulesOpen = false" />
  </main>
</template>
