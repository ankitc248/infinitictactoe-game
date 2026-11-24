import { createRouter, createWebHashHistory } from "vue-router"
import HomeView from "./views/HomeView.vue"
import AiMatchView from "./views/AiMatchView.vue"
import RoomView from "./views/RoomView.vue"

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: "/", name: "home", component: HomeView },
    { path: "/ai", name: "ai", component: AiMatchView },
    { path: "/join/:code", name: "join", component: RoomView, props: { joining: true } },
    { path: "/room/:code", name: "room", component: RoomView, props: { joining: false } },
  ],
})
