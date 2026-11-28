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
    <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="forfeit-title">
      <h2 id="forfeit-title">Forfeit this match?</h2>
      <p class="lede">You will lose this round.</p>
      <button class="cta" type="button" @click="emit('close')">Keep playing</button>
      <button class="secondary" type="button" @click="emit('confirm')">Forfeit</button>
    </section>
  </div>
</template>
