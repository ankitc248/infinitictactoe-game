<script setup lang="ts">
import MarkIcon from "./MarkIcon.vue"

defineProps<{
  leftLabel: string
  leftSymbol: "X" | "O" | null
  rightLabel: string
  rightSymbol: "X" | "O" | null
  status: string
  winner?: "X" | "O" | null
  seconds?: number | null
}>()
</script>

<template>
  <div class="turnbar">
    <p class="who" :class="leftSymbol === 'O' ? 'o' : 'x'">
      <span>{{ leftLabel }}</span>
      <MarkIcon v-if="leftSymbol" :symbol="leftSymbol" />
    </p>
    <p class="status">
      <template v-if="winner">
        <MarkIcon class="winner-mark" :class="winner === 'O' ? 'o' : 'x'" :symbol="winner" />
        <span>wins</span>
      </template>
      <template v-else>
        <span>{{ status }}</span>
        <span v-if="seconds !== null && seconds !== undefined" class="turn-timer" :class="{ low: seconds <= 2 }">{{ seconds }}s</span>
      </template>
    </p>
    <p class="who right" :class="rightSymbol === 'O' ? 'o' : 'x'">
      <MarkIcon v-if="rightSymbol" :symbol="rightSymbol" />
      <span>{{ rightLabel }}</span>
    </p>
  </div>
</template>
