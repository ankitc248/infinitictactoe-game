<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue"
import { markGeometry } from "../markSize"

const canvas = ref<HTMLCanvasElement | null>(null)
let frame = 0
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches

function onResize() {
  paint(performance.now())
}

onMounted(() => {
  window.addEventListener("resize", onResize)
  frame = requestAnimationFrame(paint)
})

onUnmounted(() => {
  window.removeEventListener("resize", onResize)
  cancelAnimationFrame(frame)
})

function paint(time = 0) {
  const surface = canvas.value
  if (!surface) return
  const width = window.innerWidth
  const screenH = window.innerHeight
  const height = screenH * 0.24
  const ratio = window.devicePixelRatio || 1
  const bitmapW = Math.max(1, Math.floor(width * ratio))
  const bitmapH = Math.max(1, Math.floor(height * ratio))
  if (surface.width !== bitmapW || surface.height !== bitmapH) {
    surface.width = bitmapW
    surface.height = bitmapH
  }
  const ctx = surface.getContext("2d")
  if (!ctx) return
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.clearRect(0, 0, width, height)

  const gap = 14
  const radius = 3.6
  const phase = reduceMotion ? 0 : time / 1100
  const amp = screenH * 0.07
  const mid = height - screenH * 0.1

  for (let row = 0, y = height - gap * 0.6; y > -gap; y -= gap, row += 1) {
    const shift = row % 2 === 0 ? 0 : gap / 2
    for (let col = 0, x = -gap + shift; x < width + gap; x += gap, col += 1) {
      const along = x / Math.max(width, 1)
      const sine = Math.sin(along * Math.PI * 4 + phase)
      const peak = 0.82 + 0.18 * Math.sin(along * Math.PI * 2 + phase * 0.2)
      const waveY = mid - sine * amp * (sine > 0 ? peak : 1)
      if (y < waveY) continue
      drawMark(ctx, x, y, radius, (row + col) % 2 === 0 ? "X" : "O")
    }
  }

  cancelAnimationFrame(frame)
  frame = reduceMotion ? 0 : requestAnimationFrame(paint)
}

function drawMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  symbol: "X" | "O",
) {
  ctx.save()
  ctx.globalAlpha = 0.16
  const ink = markGeometry(radius, 1.1)
  ctx.lineWidth = ink.stroke
  ctx.lineCap = "round"
  ctx.strokeStyle = "#ffffff"
  if (symbol === "X") {
    ctx.beginPath()
    ctx.moveTo(x - ink.half, y - ink.half)
    ctx.lineTo(x + ink.half, y + ink.half)
    ctx.moveTo(x + ink.half, y - ink.half)
    ctx.lineTo(x - ink.half, y + ink.half)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.arc(x, y, ink.radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
}
</script>

<template>
  <canvas ref="canvas" class="wave" aria-hidden="true" />
</template>
