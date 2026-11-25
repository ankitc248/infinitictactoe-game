<script setup lang="ts">
import { ref } from "vue"
import RulesDialog from "./RulesDialog.vue"

const open = ref(false)
</script>

<template>
  <button type="button" class="help" aria-label="How to play" @click="open = true">?</button>
  <RulesDialog v-if="open" @close="open = false" />
</template>
