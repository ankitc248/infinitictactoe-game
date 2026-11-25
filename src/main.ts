import { createApp } from "vue"
import App from "./App.vue"
import { router } from "./router"
import "@fontsource/schibsted-grotesk/400.css"
import "@fontsource/schibsted-grotesk/500.css"
import "@fontsource/fragment-mono/400.css"
import "./styles.css"

const app = createApp(App)
app.use(router)

const pendingJoin = new URLSearchParams(window.location.search).get("join")
if (pendingJoin && /^\d{6}$/.test(pendingJoin)) {
  const url = new URL(window.location.href)
  url.searchParams.delete("join")
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
  void router.isReady().then(() => {
    const current = router.currentRoute.value
    if (current.name === "join" && current.params.code === pendingJoin) return
    void router.replace({ name: "join", params: { code: pendingJoin } })
  })
}

app.mount("#app")
