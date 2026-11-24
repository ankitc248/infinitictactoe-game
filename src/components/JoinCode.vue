<script setup lang="ts">
import { ref } from "vue"

defineProps<{ code: string; qr: string }>()

const copied = ref(false)

async function copy(code: string) {
  const link = `${location.origin}${location.pathname}#/join/${code}`
  try {
    await navigator.clipboard.writeText(link)
    copied.value = true
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <div class="stack">
    <p class="code">{{ code }}</p>
    <img v-if="qr" class="qr" :src="qr" alt="QR code that opens this room" />
    <button class="secondary" type="button" @click="copy(code)">{{ copied ? "Link copied" : "Copy join link" }}</button>
  </div>
</template>
