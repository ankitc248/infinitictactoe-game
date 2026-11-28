<script setup lang="ts">
import { computed } from "vue"
import MarkIcon from "./MarkIcon.vue"

const props = defineProps<{
  leftLabel: string
  leftSymbol: "X" | "O" | null
  rightLabel: string
  rightSymbol: "X" | "O" | null
  status: string
  alert?: boolean
  winner?: "X" | "O" | null
  seconds?: number | null
  loading?: boolean
  wins: number
  losses: number
  oppWins: number
  oppLosses: number
  turn?: number | null
  turnSeat?: "X" | "O" | null
}>()

const leftOn = computed(() =>
  props.winner ? props.winner === props.leftSymbol : props.turnSeat != null && props.turnSeat === props.leftSymbol,
)
const rightOn = computed(() =>
  props.winner ? props.winner === props.rightSymbol : props.turnSeat != null && props.turnSeat === props.rightSymbol,
)
const note = computed(() =>
  props.status && props.status !== "Your turn" && props.status !== "Opp's turn" ? props.status : "",
)
</script>

<template>
  <div class="turnbar">
    <div class="names">
    <div class="pill" :class="{ on: leftOn }">
      <p class="who" :class="leftSymbol === 'O' ? 'o' : 'x'">
        <span>{{ leftLabel }}</span>
        <span class="mark-slot">
          <MarkIcon v-if="leftSymbol" :symbol="leftSymbol" />
          <span v-else-if="loading" class="bone bone-mark" />
        </span>
      </p>
      <p v-if="seconds != null && leftOn" class="turn-timer" :class="{ low: seconds <= 2 }">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="13.5" r="6.5" />
          <path d="M12 13.5V10M9.5 3h5M12 3v2.2M16.8 6.4 18.2 5" />
        </svg>
        <span>{{ seconds }}s</span>
      </p>
    </div>
    <div class="pill" :class="{ on: rightOn }">
      <p v-if="seconds != null && rightOn" class="turn-timer" :class="{ low: seconds <= 2 }">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="13.5" r="6.5" />
          <path d="M12 13.5V10M9.5 3h5M12 3v2.2M16.8 6.4 18.2 5" />
        </svg>
        <span>{{ seconds }}s</span>
      </p>
      <p class="who" :class="rightSymbol === 'O' ? 'o' : 'x'">
        <span class="mark-slot">
          <MarkIcon v-if="rightSymbol" :symbol="rightSymbol" />
          <span v-else-if="loading" class="bone bone-mark" />
        </span>
        <span>{{ rightLabel }}</span>
      </p>
    </div>
    </div>
    <div class="record">
      <p class="score"><b>{{ wins }}</b>W <b>{{ losses }}</b>L</p>
      <p class="turn-count">{{ turn != null ? `Turn ${turn}` : "" }}</p>
      <p class="score"><b>{{ oppWins }}</b>W <b>{{ oppLosses }}</b>L</p>
    </div>
    <p class="turn-caption" :class="{ alert }" :title="note">{{ note }}</p>
  </div>
</template>
