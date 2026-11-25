<script setup lang="ts">
import { markGeometry } from "../markSize"

defineProps<{ symbol: "X" | "O" }>()

const ink = markGeometry(24, 7)
const x0 = 32 - ink.half
const x1 = 32 + ink.half
</script>

<template>
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path
      v-if="symbol === 'X'"
      :d="`M${x0} ${x0} L${x1} ${x1} M${x1} ${x0} L${x0} ${x1}`"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-width="7"
    />
    <circle v-else cx="32" cy="32" :r="ink.radius" fill="none" stroke="currentColor" stroke-width="7" />
  </svg>
</template>
