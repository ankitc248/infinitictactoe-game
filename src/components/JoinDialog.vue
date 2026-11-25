<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from "vue"
import { codeFromText } from "../../shared/join"

const props = defineProps<{ error: string }>()
const emit = defineEmits<{ close: []; submit: [code: string] }>()

const video = ref<HTMLVideoElement | null>(null)
const boxes = ref<HTMLInputElement[]>([])
const digits = ref(["", "", "", "", "", ""])
const cameraNote = ref("")
let stream: MediaStream | null = null
let frame = 0
let stopped = false
let found = false
let zxingStop: (() => void) | null = null

onMounted(async () => {
  await nextTick()
  boxes.value[0]?.focus()
  void startCamera()
  window.addEventListener("keydown", onEscape)
})

onUnmounted(() => {
  stopped = true
  window.removeEventListener("keydown", onEscape)
  stopCamera()
})

function onEscape(event: KeyboardEvent) {
  if (event.key === "Escape") emit("close")
}

function setBox(element: unknown, index: number) {
  if (element instanceof HTMLInputElement) boxes.value[index] = element
}

function onDigit(index: number, event: Event) {
  const input = event.target as HTMLInputElement
  const value = input.value.replace(/\D/g, "")
  if (value.length > 1) {
    fillFrom(index, value)
    return
  }
  digits.value[index] = value.slice(-1)
  input.value = digits.value[index]
  if (digits.value[index] && index < 5) boxes.value[index + 1]?.focus()
  maybeSubmit()
}

function onKey(index: number, event: KeyboardEvent) {
  if (event.key === "Backspace" && !digits.value[index] && index > 0) {
    digits.value[index - 1] = ""
    boxes.value[index - 1]?.focus()
  }
}

function onPaste(event: ClipboardEvent) {
  const text = event.clipboardData?.getData("text") ?? ""
  if (!/\d/.test(text)) return
  event.preventDefault()
  fillFrom(0, text)
}

function fillFrom(start: number, text: string) {
  const incoming = text.replace(/\D/g, "").slice(0, 6 - start)
  for (let offset = 0; offset < incoming.length; offset += 1) {
    digits.value[start + offset] = incoming[offset]
  }
  const next = Math.min(5, start + incoming.length)
  boxes.value[next]?.focus()
  maybeSubmit()
}

function maybeSubmit() {
  const code = digits.value.join("")
  if (code.length === 6) emit("submit", code)
}

function codeFromScan(text: string) {
  return codeFromText(text)
}

async function startCamera() {
  if (!video.value) return
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" } },
    })
    video.value.srcObject = stream
    await video.value.play()
    const Detector = (window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector
    if (Detector) {
      const detector = new Detector({ formats: ["qr_code"] })
      const tick = async () => {
        if (stopped || found || !video.value) return
        try {
          const codes = await detector.detect(video.value)
          const code = codeFromScan(codes[0]?.rawValue ?? "")
          if (code) {
            found = true
            emit("submit", code)
            return
          }
        } catch {
          /* a single missed frame should not stop the camera */
        }
        frame = window.requestAnimationFrame(() => void tick())
      }
      void tick()
      return
    }
    const { BrowserQRCodeReader } = await import("@zxing/browser")
    const reader = new BrowserQRCodeReader()
    const controls = await reader.decodeFromVideoElement(video.value, (result) => {
      const code = codeFromScan(result?.getText() ?? "")
      if (!code || found) return
      found = true
      emit("submit", code)
    })
    zxingStop = () => controls.stop()
  } catch {
    cameraNote.value = "Camera is unavailable. Enter the code below."
  }
}

function stopCamera() {
  window.cancelAnimationFrame(frame)
  zxingStop?.()
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
}
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <section class="dialog" role="dialog" aria-modal="true" aria-labelledby="join-title" @paste="onPaste">
      <h2 id="join-title">Join match</h2>
      <p class="field-label">Scan code</p>
      <div class="scanner">
        <video ref="video" muted playsinline />
      </div>
      <p v-if="cameraNote" class="hint">{{ cameraNote }}</p>
      <p class="or">OR</p>
      <p class="field-label">Enter code</p>
      <div class="otp" role="group" aria-label="Six digit room code">
        <input
          v-for="index in 6"
          :key="index"
          :ref="(element) => setBox(element, index - 1)"
          :value="digits[index - 1]"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          :aria-label="`Digit ${index}`"
          @input="onDigit(index - 1, $event)"
          @keydown="onKey(index - 1, $event)"
        />
      </div>
      <p v-if="props.error" class="error">{{ props.error }}</p>
      <button class="secondary" type="button" @click="emit('close')">Close</button>
    </section>
  </div>
</template>
