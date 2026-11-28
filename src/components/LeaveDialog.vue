<script setup lang="ts">
import { onMounted, onUnmounted } from "vue"

const emit = defineEmits<{ close: []; confirm: [] }>()

function onKey(event: KeyboardEvent) {
  if (event.key === "Escape") emit("close")
}

onMounted(() => window.addEventListener("keydown", onKey))
onUnmounted(() => window.removeEventListener("keydown", onKey))
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="leave-title">
      <h2 id="leave-title">Leave this match?</h2>
      <p class="lede">The match pauses until you rejoin with the same code.</p>
      <button class="cta" type="button" @click="emit('close')">Keep playing</button>
      <button class="secondary" type="button" @click="emit('confirm')">Leave match</button>
    </section>
  </div>
</template>
