<script setup lang="ts">
import FloatingMarks from "./components/FloatingMarks.vue"
</script>

<template>
  <FloatingMarks />
  <router-view v-slot="{ Component, route }">
    <transition name="rise" mode="out-in" appear>
      <component :is="Component" :key="route.fullPath" />
    </transition>
  </router-view>
</template>
