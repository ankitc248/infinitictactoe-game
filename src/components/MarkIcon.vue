<script setup lang="ts">
defineProps<{ symbol: "X" | "O" }>()
</script>

<template>
  <svg viewBox="0 0 64 64" aria-hidden="true">
    <path
      v-if="symbol === 'X'"
      d="M18 18 L46 46 M46 18 L18 46"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-width="7"
    />
    <circle v-else cx="32" cy="32" r="15" fill="none" stroke="currentColor" stroke-width="7" />
  </svg>
</template>
