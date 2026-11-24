<script setup lang="ts">
import { ref } from "vue"
import { useRouter } from "vue-router"
import { useInstall } from "../composables/useInstall"
import { usePlayer } from "../composables/usePlayer"
import { convexUrl, getClient, roomApi } from "../net/convexClient"

const router = useRouter()
const { name, playerId, displayName } = usePlayer()
const { canInstall, iosHint, install } = useInstall()
const code = ref("")
const error = ref("")
const busy = ref(false)

function playAi() {
  router.push({ name: "ai" })
}

async function createRoom() {
  error.value = ""
  const client = getClient()
  if (!client || !convexUrl()) {
    error.value = "Online rooms need VITE_CONVEX_URL. Solo play works without it."
    return
  }
  busy.value = true
  try {
    const created = await client.mutation(roomApi.create, { playerId, name: displayName.value })
    await router.push({ name: "room", params: { code: created.code } })
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Could not create a room"
  } finally {
    busy.value = false
  }
}

function joinRoom() {
  const digits = code.value.replace(/\D/g, "").slice(0, 6)
  if (digits.length !== 6) {
    error.value = "Enter the 6-digit code."
    return
  }
  if (!convexUrl()) {
    error.value = "Online rooms need VITE_CONVEX_URL. Solo play works without it."
    return
  }
  router.push({ name: "join", params: { code: digits } })
}
</script>

<template>
  <main class="shell home">
    <header>
      <p class="eyebrow">Three marks, then the oldest fades</p>
      <h1>Infiintactoe</h1>
      <p class="lede">An unbounded board. Get three of yours in a row before your oldest mark disappears.</p>
    </header>
    <label>
      <span>Your name</span>
      <input v-model="name" maxlength="16" autocomplete="nickname" placeholder="Player" />
    </label>
    <div class="stack">
      <button type="button" @click="playAi">Play vs AI</button>
      <button type="button" class="secondary" :disabled="busy" @click="createRoom">Create room</button>
    </div>
    <form class="card stack" @submit.prevent="joinRoom">
      <label>
        <span>Room code</span>
        <input v-model="code" inputmode="numeric" maxlength="6" placeholder="6 digits" />
      </label>
      <button type="submit" class="secondary">Join</button>
    </form>
    <p v-if="error" class="error">{{ error }}</p>
    <button v-if="canInstall" type="button" class="secondary" @click="install">Add to Home Screen</button>
    <p v-else-if="iosHint" class="hint">On iPhone, use Share, then Add to Home Screen. After one visit, the AI works offline.</p>
    <p v-else class="hint">Install the app from the browser menu. After one visit, the search AI works offline.</p>
  </main>
</template>
