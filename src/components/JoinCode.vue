<script setup lang="ts">
import { ref, watch } from "vue"
import { joinLink } from "../../shared/join"

const props = defineProps<{ code: string; qr: string }>()

const note = ref("")
const card = ref<File | null>(null)

watch(
  () => [props.code, props.qr] as const,
  () => {
    card.value = null
    if (props.qr) void buildCard(props.code, props.qr).then((file) => {
      card.value = file
    })
  },
  { immediate: true },
)

async function share() {
  note.value = ""
  const link = joinLink(props.code)
  const file = card.value
  const text = `Join my infinitictactoe match. Code ${props.code}`
  const withFile: ShareData = { title: "infinitictactoe", text, files: file ? [file] : undefined }
  if (navigator.share) {
    try {
      const canFile = Boolean(file && navigator.canShare?.({ files: [file] }))
      await navigator.share(canFile ? withFile : { title: "infinitictactoe", text, url: link })
      return
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return
    }
  }
  note.value = "Couldn't share"
}

function buildCard(code: string, qr: string) {
  return new Promise<File | null>((resolve) => {
    const image = new Image()
    image.onload = () => {
      const width = 520
      const header = 132
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = header + width
      const ctx = canvas.getContext("2d")
      if (!ctx) {
        resolve(null)
        return
      }
      ctx.fillStyle = "#0a0a0a"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = "#f4f4f5"
      ctx.font = "500 56px 'Fragment Mono', ui-monospace, monospace"
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(code, width / 2, header / 2)
      const pad = 36
      ctx.drawImage(image, pad, header, width - pad * 2, width - pad * 2)
      canvas.toBlob((blob) => {
        resolve(blob ? new File([blob], `infinitictactoe-${code}.png`, { type: "image/png" }) : null)
      }, "image/png")
    }
    image.onerror = () => resolve(null)
    image.src = qr
  })
}
</script>

<template>
  <div class="stack">
    <p class="hint share-note">Share this with your opponent</p>
    <p v-if="code" class="code">{{ code }}</p>
    <p v-else class="code" aria-hidden="true"><span class="bone code-bone" /></p>
    <div class="qr-slot">
      <img v-if="qr" class="qr" :src="qr" alt="QR code that opens this room" />
      <div v-else class="bone qr-skeleton" aria-hidden="true" />
    </div>
    <button class="secondary" type="button" @click="share">{{ note || "Share" }}</button>
  </div>
</template>
