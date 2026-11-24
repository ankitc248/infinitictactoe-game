import { onMounted, ref } from "vue"

type InstallPrompt = Event & { prompt: () => Promise<void> }

export function useInstall() {
  const canInstall = ref(false)
  const iosHint = ref(false)
  let deferred: InstallPrompt | null = null

  onMounted(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
    if (standalone) return
    const ua = navigator.userAgent
    iosHint.value = /iPhone|iPad/.test(ua)
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault()
      deferred = event as InstallPrompt
      canInstall.value = true
    })
  })

  async function install() {
    if (!deferred) return
    await deferred.prompt()
    canInstall.value = false
    deferred = null
  }

  return { canInstall, iosHint, install }
}
