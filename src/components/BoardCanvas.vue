<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue"
import { winningCells } from "../../shared/rules/apply"
import { marksFor, readMarks, readRules, readWinner, type GameBlob, type Mark, type Symbol } from "../../shared/rules/read"
import { markGeometry } from "../markSize"

const SIZE = 3

const props = defineProps<{
  game: GameBlob
  interactive: boolean
  preview: Symbol | null
}>()

const emit = defineEmits<{ place: [x: number, y: number]; settled: [] }>()
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches

const canvas = ref<HTMLCanvasElement | null>(null)
let observer: ResizeObserver | null = null
let layout = { originX: 0, originY: 0, cell: 1 }
const hover = ref<{ x: number; y: number } | null>(null)
const fresh = ref(new Set<number>())
const leaving = ref<Mark[]>([])
let known = new Set<number>()
let previous: Mark[] = []
let primed = false

const marks = computed(() =>
  readMarks(props.game).filter((mark) => mark.x >= 0 && mark.y >= 0 && mark.x < SIZE && mark.y < SIZE),
)

watch(marks, (list) => {
  const ids = new Set(list.map((mark) => mark.seq))
  if (primed) {
    const born = new Set(fresh.value)
    for (const mark of list) {
      if (!known.has(mark.seq)) born.add(mark.seq)
    }
    fresh.value = born
    const dropped = previous.filter((mark) => !ids.has(mark.seq))
    if (dropped.length) leaving.value = [...leaving.value.filter((mark) => !ids.has(mark.seq)), ...dropped]
  }
  primed = true
  known = ids
  previous = list
}, { immediate: true })

function shade(mark: Mark) {
  const mine = marksFor(marks.value, mark.symbol)
  const oldest = mine.length >= readRules(props.game).maxMarksPerPlayer && mark.seq === mine[0]?.seq
  return oldest ? 0.45 : 1
}

function drop(seq: number) {
  leaving.value = leaving.value.filter((mark) => mark.seq !== seq)
}

onMounted(() => {
  if (!canvas.value) return
  observer = new ResizeObserver(() => draw())
  observer.observe(canvas.value)
  draw()
})

onUnmounted(() => {
  observer?.disconnect()
  window.clearTimeout(lineTimer)
})

function draw() {
  const surface = canvas.value
  if (!surface) return
  const rect = surface.getBoundingClientRect()
  const ratio = window.devicePixelRatio || 1
  const width = Math.max(1, Math.floor(rect.width * ratio))
  const height = Math.max(1, Math.floor(rect.height * ratio))
  if (surface.width !== width || surface.height !== height) {
    surface.width = width
    surface.height = height
  }
  const ctx = surface.getContext("2d")
  if (!ctx) return
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  const viewW = rect.width
  const viewH = rect.height
  ctx.clearRect(0, 0, viewW, viewH)
  ctx.fillStyle = "#0a0a0a"
  ctx.fillRect(0, 0, viewW, viewH)

  const grid = Math.min(viewW, viewH)
  const cell = grid / SIZE
  const originX = (viewW - grid) / 2
  const originY = (viewH - grid) / 2
  layout = { originX, originY, cell }

  const here = hover.value
  if (here && props.interactive) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)"
    ctx.fillRect(originX + here.x * cell, originY + here.y * cell, cell, cell)
  }

  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)"
  ctx.lineWidth = 1.5
  ctx.beginPath()
  for (let index = 1; index < SIZE; index += 1) {
    const x = originX + index * cell
    const y = originY + index * cell
    ctx.moveTo(x, originY)
    ctx.lineTo(x, originY + grid)
    ctx.moveTo(originX, y)
    ctx.lineTo(originX + grid, y)
  }
  ctx.stroke()
}

function cellAt(px: number, py: number) {
  const rect = canvas.value?.getBoundingClientRect()
  if (!rect) return null
  const col = Math.floor((px - rect.left - layout.originX) / layout.cell)
  const row = Math.floor((py - rect.top - layout.originY) / layout.cell)
  if (col < 0 || row < 0 || col >= SIZE || row >= SIZE) return null
  return { x: col, y: row }
}

function onMove(event: PointerEvent) {
  const cell = cellAt(event.clientX, event.clientY)
  const same = cell?.x === hover.value?.x && cell?.y === hover.value?.y
  hover.value = cell
  if (!same) draw()
}

function onLeave() {
  if (!hover.value) return
  hover.value = null
  draw()
}

function onClick(event: PointerEvent) {
  if (!props.interactive) return
  const cell = cellAt(event.clientX, event.clientY)
  if (cell) emit("place", cell.x, cell.y)
}

const ink = markGeometry(30, 8)

function arm(mark: Mark, which: "a" | "b") {
  const x = mark.x * 100 + 50
  const y = mark.y * 100 + 50
  const r = ink.half
  return which === "a" ? `M ${x - r} ${y - r} L ${x + r} ${y + r}` : `M ${x + r} ${y - r} L ${x - r} ${y + r}`
}

function ring(mark: Mark) {
  const x = mark.x * 100 + 50
  const y = mark.y * 100 + 50
  const r = ink.radius
  return `M ${x} ${y - r} A ${r} ${r} 0 1 1 ${x - 0.01} ${y - r}`
}

const winLine = computed(() => {
  const symbol = readWinner(props.game)
  if (!symbol) return null
  const rules = readRules(props.game)
  const line = winningCells(readMarks(props.game), symbol, rules.winLength)
  if (!line || line.length < 2) return null
  const cell = 300 / SIZE
  const first = line[0]
  const last = line[line.length - 1]
  return {
    symbol,
    x1: first.x * cell + cell / 2,
    y1: first.y * cell + cell / 2,
    x2: last.x * cell + cell / 2,
    y2: last.y * cell + cell / 2,
  }
})

let lineTimer = 0
watch(() => readWinner(props.game), (symbol) => {
  window.clearTimeout(lineTimer)
  if (!symbol) return
  if (!winLine.value || reduceMotion) {
    emit("settled")
    return
  }
  lineTimer = window.setTimeout(() => {
    if (readWinner(props.game) === symbol) emit("settled")
  }, 350)
})

const ghost = computed(() => {
  const cell = hover.value
  if (!cell || !props.preview || !props.interactive) return null
  if (marks.value.some((mark) => mark.x === cell.x && mark.y === cell.y)) return null
  return { x: cell.x, y: cell.y, symbol: props.preview, seq: -1, playerId: "", placedAt: 0 }
})
</script>

<template>
  <div class="board-wrap" :class="{ live: interactive }">
    <canvas
      ref="canvas"
      aria-label="3 by 3 board. Tap an empty cell to play."
      @pointermove="onMove"
      @pointerleave="onLeave"
      @pointerup="onClick"
    />
    <svg class="board-ink" viewBox="0 0 300 300" aria-hidden="true">
      <g
        v-for="mark in marks"
        :key="mark.seq"
        :class="mark.symbol === 'O' ? 'o' : 'x'"
        :style="{ opacity: shade(mark) }"
      >
        <template v-if="mark.symbol === 'X'">
          <path :class="{ pencil: fresh.has(mark.seq) }" pathLength="1" :d="arm(mark, 'a')" />
          <path :class="{ pencil: fresh.has(mark.seq), late: fresh.has(mark.seq) }" pathLength="1" :d="arm(mark, 'b')" />
        </template>
        <path v-else :class="{ pencil: fresh.has(mark.seq) }" pathLength="1" :d="ring(mark)" />
      </g>
      <g v-for="mark in leaving" :key="`out-${mark.seq}`" class="leave" :class="mark.symbol === 'O' ? 'o' : 'x'" @animationend="drop(mark.seq)">
        <template v-if="mark.symbol === 'X'">
          <path pathLength="1" :d="arm(mark, 'a')" />
          <path pathLength="1" :d="arm(mark, 'b')" />
        </template>
        <path v-else pathLength="1" :d="ring(mark)" />
      </g>
      <line
        v-if="winLine"
        class="win-line"
        :class="winLine.symbol === 'O' ? 'o' : 'x'"
        pathLength="1"
        :x1="winLine.x1"
        :y1="winLine.y1"
        :x2="winLine.x2"
        :y2="winLine.y2"
      />
      <g v-if="ghost" class="ghost" :class="ghost.symbol === 'O' ? 'o' : 'x'">
        <template v-if="ghost.symbol === 'X'">
          <path :d="arm(ghost, 'a')" />
          <path :d="arm(ghost, 'b')" />
        </template>
        <path v-else :d="ring(ghost)" />
      </g>
    </svg>
  </div>
</template>
