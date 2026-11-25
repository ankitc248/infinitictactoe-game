import { computed } from "vue"

const STORAGE_KEY = "infinitictactoe.player"

function loadId(): string {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { playerId?: string }
      if (typeof parsed.playerId === "string" && parsed.playerId) return parsed.playerId
    }
  } catch {
    /* a broken save just starts over */
  }
  const playerId = crypto.randomUUID()
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ playerId }))
  return playerId
}

const playerId = loadId()

export function usePlayer() {
  return {
    playerId,
    displayName: computed(() => "Player"),
  }
}
