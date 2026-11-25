<script setup lang="ts">
import { ref } from "vue"
import { useRouter } from "vue-router"
import JoinDialog from "../components/JoinDialog.vue"
import { useInstall } from "../composables/useInstall"
import { usePlayer } from "../composables/usePlayer"
import { convexUrl, getClient, roomApi } from "../net/convexClient"
import { friendlyError } from "../net/friendlyError"

const router = useRouter()
const { playerId, displayName } = usePlayer()
const { canInstall, install } = useInstall()
const error = ref("")
const busy = ref(false)
const joinOpen = ref(false)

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
          <svg viewBox="0 0 120 60">
            <path d="M20 30C20 12 40 12 60 30C80 48 100 48 100 30C100 12 80 12 60 30C40 48 20 48 20 30Z" />
          </svg>
          <svg class="depth" viewBox="0 0 120 60">
            <path d="M20 30C20 12 40 12 60 30C80 48 100 48 100 30C100 12 80 12 60 30C40 48 20 48 20 30Z" />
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
    </div>
    <p v-if="error && !joinOpen" class="error">{{ error }}</p>
    <button v-if="canInstall" type="button" class="secondary" @click="install">Add to Home Screen</button>
    <JoinDialog v-if="joinOpen" :error="error" @close="joinOpen = false" @submit="joinRoom" />
  </main>
</template>
