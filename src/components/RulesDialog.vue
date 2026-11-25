<script setup lang="ts">
import { onMounted, onUnmounted } from "vue"

const emit = defineEmits<{ close: [] }>()

function onKey(event: KeyboardEvent) {
  if (event.key === "Escape") emit("close")
}

onMounted(() => window.addEventListener("keydown", onKey))
onUnmounted(() => window.removeEventListener("keydown", onKey))
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="rules-title">
      <h2 id="rules-title">How to play</h2>
      <ul class="rules">
        <li>Get three in a row on the 3 by 3 board.</li>
        <li>Each player keeps three marks. A fourth placement removes that player's oldest mark. The mark about to disappear is dimmer.</li>
        <li>Each turn lasts 5 seconds. If time runs out, that turn is skipped.</li>
        <li>Go again keeps the W and L tally. New game starts it over.</li>
      </ul>
      <button class="secondary" type="button" @click="emit('close')">Close</button>
    </section>
  </div>
</template>
