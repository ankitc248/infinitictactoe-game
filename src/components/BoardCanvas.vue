<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from "vue"
import { ageOf, readMarks, type GameBlob, type Mark } from "../../shared/rules/read"

const props = defineProps<{
  game: GameBlob
  interactive: boolean
}>()

const emit = defineEmits<{ place: [x: number, y: number] }>()

const canvas = ref<HTMLCanvasElement | null>(null)
const readout = ref("0, 0")
const camera = { cx: 0, cy: 0, cell: 64 }
type Pointer = { x: number; y: number }
const pointers = new Map<number, Pointer>()
let panOrigin: { x: number; y: number; cx: number; cy: number } | null = null
let pinchOrigin: { distance: number; cell: number } | null = null
let moved = false

let observer: ResizeObserver | null = null

onMounted(() => {
  if (!canvas.value) return
  observer = new ResizeObserver(() => draw())
  observer.observe(canvas.value)
  canvas.value.addEventListener("wheel", onWheel, { passive: false })
  draw()
})

onUnmounted(() => {
  observer?.disconnect()
  canvas.value?.removeEventListener("wheel", onWheel)
})

watch(
  () => props.game,
  () => draw(),
  { deep: true },
)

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
  ctx.fillStyle = "#f7f1e6"
  ctx.fillRect(0, 0, viewW, viewH)

  const cell = camera.cell
  const minX = Math.floor(camera.cx - viewW / 2 / cell) - 1
  const maxX = Math.ceil(camera.cx + viewW / 2 / cell) + 1
  const minY = Math.floor(camera.cy - viewH / 2 / cell) - 1
  const maxY = Math.ceil(camera.cy + viewH / 2 / cell) + 1

  ctx.strokeStyle = "rgba(36, 28, 22, 0.16)"
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = minX; x <= maxX; x += 1) {
    const sx = screenX(x - 0.5, viewW)
    ctx.moveTo(sx, 0)
    ctx.lineTo(sx, viewH)
  }
  for (let y = minY; y <= maxY; y += 1) {
    const sy = screenY(y - 0.5, viewH)
    ctx.moveTo(0, sy)
    ctx.lineTo(viewW, sy)
  }
  ctx.stroke()

  const marks = readMarks(props.game)
  for (const mark of marks) drawMark(ctx, mark, marks, viewW, viewH, 1)
}

function drawMark(
  ctx: CanvasRenderingContext2D,
  mark: Mark,
  marks: Mark[],
  viewW: number,
  viewH: number,
  alpha: number,
) {
  const sx = screenX(mark.x, viewW)
  const sy = screenY(mark.y, viewH)
  const age = ageOf(mark, marks)
  const radius = camera.cell * 0.28
  ctx.save()
  ctx.globalAlpha = age === 1 ? alpha * 0.55 : alpha
  ctx.lineWidth = Math.max(2, camera.cell * 0.06)
  ctx.strokeStyle = mark.symbol === "X" ? "#1d3c5a" : "#c24b32"
  ctx.fillStyle = ctx.strokeStyle
  if (mark.symbol === "X") {
    ctx.beginPath()
    ctx.moveTo(sx - radius, sy - radius)
    ctx.lineTo(sx + radius, sy + radius)
    ctx.moveTo(sx + radius, sy - radius)
    ctx.lineTo(sx - radius, sy + radius)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.arc(sx, sy, radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.font = `${Math.max(11, camera.cell * 0.22)}px "Avenir Next", sans-serif`
  ctx.fillText(String(age), sx + radius * 0.7, sy - radius * 0.7)
  ctx.restore()
}

function screenX(x: number, viewW: number) {
  return viewW / 2 + (x - camera.cx) * camera.cell
}

function screenY(y: number, viewH: number) {
  return viewH / 2 + (y - camera.cy) * camera.cell
}

function cellAt(px: number, py: number) {
  const rect = canvas.value?.getBoundingClientRect()
  if (!rect) return { x: 0, y: 0 }
  const dx = px - rect.left - rect.width / 2
  const dy = py - rect.top - rect.height / 2
  return { x: Math.round(camera.cx + dx / camera.cell), y: Math.round(camera.cy + dy / camera.cell) }
}

function onDown(event: PointerEvent) {
  canvas.value?.setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  moved = false
  if (pointers.size === 1) {
    panOrigin = { x: event.clientX, y: event.clientY, cx: camera.cx, cy: camera.cy }
    pinchOrigin = null
  } else if (pointers.size === 2) {
    pinchOrigin = { distance: span(), cell: camera.cell }
  }
}

function onMove(event: PointerEvent) {
  if (!pointers.has(event.pointerId)) return
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  const here = cellAt(event.clientX, event.clientY)
  readout.value = `${here.x}, ${here.y}`
  if (pointers.size === 2 && pinchOrigin) {
    const distance = span()
    if (pinchOrigin.distance > 0) {
      camera.cell = clamp(pinchOrigin.cell * (distance / pinchOrigin.distance), 36, 120)
      moved = true
      draw()
    }
    return
  }
  if (!panOrigin) return
  const dx = event.clientX - panOrigin.x
  const dy = event.clientY - panOrigin.y
  if (Math.hypot(dx, dy) > 8) moved = true
  if (moved) {
    camera.cx = panOrigin.cx - dx / camera.cell
    camera.cy = panOrigin.cy - dy / camera.cell
    draw()
  }
}

function onUp(event: PointerEvent) {
  const origin = panOrigin
  pointers.delete(event.pointerId)
  if (pointers.size < 2) pinchOrigin = null
  if (pointers.size === 0) panOrigin = null
  if (!moved && origin && props.interactive && event.type !== "pointercancel") {
    const cell = cellAt(event.clientX, event.clientY)
    emit("place", cell.x, cell.y)
  }
}

function onWheel(event: WheelEvent) {
  event.preventDefault()
  camera.cell = clamp(camera.cell * (event.deltaY > 0 ? 0.92 : 1.08), 36, 120)
  draw()
}

function recenter() {
  const marks = readMarks(props.game)
  if (marks.length === 0) {
    camera.cx = 0
    camera.cy = 0
  } else {
    const xs = marks.map((mark) => mark.x)
    const ys = marks.map((mark) => mark.y)
    camera.cx = (Math.min(...xs) + Math.max(...xs)) / 2
    camera.cy = (Math.min(...ys) + Math.max(...ys)) / 2
  }
  draw()
}

function span() {
  const points = [...pointers.values()]
  if (points.length < 2) return 0
  return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

defineExpose({ recenter })
</script>

<template>
  <div class="board-wrap">
    <canvas
      ref="canvas"
      aria-label="Infinite board. Drag to pan, tap an empty cell to play."
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
    />
    <button class="secondary float" type="button" @click="recenter">Recenter</button>
    <p class="hint float" style="left: 12px; right: auto; bottom: 18px">{{ readout }}</p>
  </div>
</template>
