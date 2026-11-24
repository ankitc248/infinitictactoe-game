import { computed, ref, watch } from "vue"

const STORAGE_KEY = "infinitictactoe.player"

type Saved = { playerId: string; name: string }

function load(): Saved {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Saved>
      if (typeof parsed.playerId === "string" && parsed.playerId) {
        return { playerId: parsed.playerId, name: typeof parsed.name === "string" ? parsed.name : "" }
      }
    }
  } catch {
    /* a broken save just starts over */
  }
  const playerId = crypto.randomUUID()
  const saved = { playerId, name: "" }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))
  return saved
}

const saved = load()
const playerId = saved.playerId
const name = ref(saved.name)

watch(name, (value) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ playerId, name: value.slice(0, 16) }))
})

export function usePlayer() {
  return {
    playerId,
    name,
    displayName: computed(() => name.value.trim().slice(0, 16) || "Player"),
  }
}
