import { onMounted, onUnmounted, ref } from "vue"

export function useOnline() {
  const online = ref(typeof navigator === "undefined" ? true : navigator.onLine)

  function sync() {
    online.value = navigator.onLine
    document.documentElement.classList.toggle("offline", !online.value)
  }

  onMounted(() => {
    sync()
    window.addEventListener("online", sync)
    window.addEventListener("offline", sync)
  })

  onUnmounted(() => {
    window.removeEventListener("online", sync)
    window.removeEventListener("offline", sync)
  })

  return online
}
