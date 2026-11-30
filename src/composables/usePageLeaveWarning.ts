import { onMounted, onUnmounted, type Ref } from "vue"

export function usePageLeaveWarning(active: Ref<boolean>) {
  function onLeave(event: BeforeUnloadEvent) {
    if (!active.value) return
    event.preventDefault()
    event.returnValue = ""
  }

  onMounted(() => window.addEventListener("beforeunload", onLeave))
  onUnmounted(() => window.removeEventListener("beforeunload", onLeave))
}
