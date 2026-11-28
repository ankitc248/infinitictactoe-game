<script setup lang="ts">
import FloatingMarks from "./components/FloatingMarks.vue"
import { useOnline } from "./composables/useOnline"

const online = useOnline()
const buildId = __BUILD_ID__
</script>

<template>
  <p v-if="!online" class="offline-banner">No network. You can still play with AI</p>
  <p class="build-id">{{ buildId }}</p>
  <FloatingMarks />
  <router-view v-slot="{ Component, route }">
    <transition name="rise" mode="out-in" appear>
      <component :is="Component" :key="route.fullPath" />
    </transition>
  </router-view>
</template>
