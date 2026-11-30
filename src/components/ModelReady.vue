<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue"
import { watchLocalModel } from "../ai/engine"
import { LOCAL_MODEL_NAME } from "../../shared/ai/prompt"

const ready = ref(false)
let stop = () => {}

onMounted(() => {
  stop = watchLocalModel((value) => {
    ready.value = value
  })
})

onUnmounted(() => stop())
</script>

<template>
  <span v-if="ready" class="model-ready" tabindex="0" role="img" :aria-label="`${LOCAL_MODEL_NAME} saved on this device`" aria-describedby="model-ready-tip">
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M11 2.2 12.5 7.4 17.8 8.9 12.5 10.4 11 15.6 9.5 10.4 4.2 8.9 9.5 7.4 11 2.2Z" />
      <path d="M18.2 12.6 19.2 15.5 22.1 16.5 19.2 17.5 18.2 20.4 17.2 17.5 14.3 16.5 17.2 15.5 18.2 12.6Z" />
      <path d="M6.5 14.4 7.2 16.4 9.2 17.1 7.2 17.8 6.5 19.8 5.8 17.8 3.8 17.1 5.8 16.4 6.5 14.4Z" />
    </svg>
    <span id="model-ready-tip" class="model-ready-tip" role="tooltip">{{ LOCAL_MODEL_NAME }} saved on this device</span>
  </span>
</template>
