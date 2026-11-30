<script setup lang="ts">
import { ref } from "vue"
import { useRouter } from "vue-router"
import JoinDialog from "../components/JoinDialog.vue"
import ModelReady from "../components/ModelReady.vue"
import RulesDialog from "../components/RulesDialog.vue"
import { useInstall } from "../composables/useInstall"
import { useOnline } from "../composables/useOnline"
import { usePlayer } from "../composables/usePlayer"
import { convexUrl, getClient, roomApi } from "../net/convexClient"
import { clearResume, readResume, type SavedGame } from "../resume"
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
const online = useOnline()
const saved = ref<SavedGame | null>(readResume())
const error = ref("")
const busy = ref(false)
const joinOpen = ref(false)
const rulesOpen = ref(false)

function playAi() {
  if (readResume()?.kind === "ai") clearResume()
  router.push({ name: "ai" })
}

function continueGame() {
  const game = saved.value
  if (!game) return
  if (game.kind === "ai") {
    router.push({ name: "ai" })
    return
  }
  if (!online.value) return
  router.push({ name: "room", params: { code: game.code } })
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
    <ModelReady />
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
      <button v-if="saved" type="button" class="cta" :disabled="saved.kind === 'room' && !online" @click="continueGame">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 8.2A5.2 5.2 0 1 1 6.4 14" />
          <path d="M8 4.8v3.8h3.8" />
        </svg>
        {{ saved.kind === "ai" ? "Continue vs AI" : "Continue match" }}
      </button>
      <button type="button" :class="saved ? 'secondary' : 'cta'" @click="playAi">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="8" width="14" height="10" rx="3" />
          <path d="M12 8V4.5M9.2 12.2h.01M14.8 12.2h.01" />
        </svg>
        Play vs AI
      </button>
      <button type="button" class="secondary" :disabled="busy || !online" @click="createRoom">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8.5v7M8.5 12h7" />
        </svg>
        Host a match
      </button>
      <button type="button" class="secondary" :disabled="!online" @click="openJoin">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.5 12h11M12 7.5 16.5 12 12 16.5" />
        </svg>
        Join match
      </button>
      <button type="button" class="secondary" @click="rulesOpen = true">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8" />
          <path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.7.3-1.1.9-1.1 1.6V14.2" />
          <circle cx="11.8" cy="16.8" r="0.7" fill="currentColor" stroke="none" />
        </svg>
        How to play
      </button>
      <button v-if="canInstall" type="button" class="secondary" @click="install">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="7" y="3" width="10" height="18" rx="2.2" />
          <path d="M12 8.2v6M9 11.2h6" />
        </svg>
        Add to Home Screen
      </button>
    </div>
    <p v-if="error && !joinOpen" class="error">{{ error }}</p>
    <JoinDialog v-if="joinOpen" :error="error" @close="joinOpen = false" @submit="joinRoom" />
    <RulesDialog v-if="rulesOpen" @close="rulesOpen = false" />
  </main>
</template>
