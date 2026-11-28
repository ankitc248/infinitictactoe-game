# infinitictactoe

A 3 by 3 tic-tac-toe game. Each player keeps three marks. The fourth mark removes that player's oldest one, and the mark about to go is dimmer. Three in a row wins.

Play it at [https://upbeat-goldfinch-934.convex.site](https://upbeat-goldfinch-934.convex.site).

The screen is one narrow column, centered, with no page scrollbar. Screens slide up when you move between them. Marks are drawn as pencil strokes.

## Tech

| Piece | What it is |
| --- | --- |
| Vue 3 | Interface. Components use `<script setup>`. |
| Vue Router 4 | Hash routes: `#/`, `#/ai`, `#/room/:code`, `#/join/:code`. |
| TypeScript | App, shared rules, and Convex functions. |
| Vite 6 | Dev server and production build. `vue-tsc` checks types before the build. |
| Vitest | Tests for the rules, the clock, and the search AI. |
| Convex | Rooms, moves, heartbeats, and the scheduled turn expiry. |
| Convex static hosting | Serves the built site from the same production deployment. |
| vite-plugin-pwa | Installable app, with Workbox caching the shell and the local model runtime. |
| WebLLM (`@mlc-ai/web-llm`) | Generative opponent. The model runs in the browser and is not sent to a server. |
| Web Worker | Easy and Hard search so the UI stays responsive. |
| `qrcode` | Room QR on the host screen, and the image used by Share. |
| ZXing (`@zxing/browser`) | Reads a room QR from the camera on Join. |
| Schibsted Grotesk | Interface type. |
| Fragment Mono | Room code. |

The rules live in `shared/rules` and are imported by both the Vue app and the Convex functions, so a move is judged the same way everywhere.

## How a match is decided

- The board is 3 by 3. Three in a row wins.
- Each player keeps three marks. A fourth placement deletes that player's oldest mark first.
- The mark that will disappear next is drawn dimmer.
- A turn lasts 5 seconds. If it expires, the turn is skipped. The player does not lose.
- After a line, a stroke is drawn through the winning cells, then the result appears.
- **Go again** keeps the W/L tally. **New game** resets it.
- Forfeit asks first, then counts as a loss for the player who leaves.

Solo play does not need an account or a network. Online play needs `VITE_CONVEX_URL`. On one computer, the second player has to use a private window, because both normal tabs share the same saved player id.

## App icon

![App icon](screenshots/app-icon.png)

The icon is the home-screen infinity set on a diagonal: a white teardrop loop, a white X in the upper loop, and a purple O in the lower loop, on the same charcoal gradient as the buttons. The favicon is `public/favicon.svg`. The installed app uses `public/icons/icon-192.png` and `public/icons/icon-512.png`.

## Home

![Home](screenshots/home.png)

Route: `#/`

The spinning infinity mark sits above the eyebrow "Three marks, then the oldest fades." X is in the left loop and O is in the right. The mark holds still when the system asks for reduced motion.

The column has four actions. The label stays centered and the icon sits on the right.

- **Play vs AI** opens a local match.
- **Host a match** creates a Convex room and opens the share screen.
- **Join match** opens the code dialog.
- **How to play** opens the rules.

A faint field of X and O marks drifts along the bottom of every screen. If the browser can install the app, an **Add to Home Screen** button appears under the stack.

## How to play

![How to play](screenshots/how-to-play.png)

The same rules dialog opens from Home and from the round **?** button at the top right of a match. Escape or the backdrop closes it. The rules are a visible bullet list: three in a row, three marks then the oldest fades, a 5 second turn that skips instead of losing, and the difference between Go again and New game.

## Join match

![Join match](screenshots/join-match.png)

Join is a dialog, not a separate page. The camera preview fills the scan box and looks for a room QR. Under it, six boxes take the room code. A full code goes to `#/join/:code`, which joins the room and then replaces the address with `#/room/:code`. If the camera is blocked, the code boxes still work.

## Play vs AI

![Play vs AI](screenshots/vs-ai.png)

Route: `#/ai`

Easy, Hard, and Generative sit in one switch. The selected mode is white. Easy and Hard search the board in a worker. Generative downloads a small model onto the device the first time, shows that progress on the status line, and falls back to search if the model cannot answer.

The board is a square under the switch. Empty cells preview the mark you are about to place. Your side is on the left and the opponent is on the right. The player whose turn it is gets the white pill, and the stopwatch sits inside that pill. Wins, losses, and the turn number share the flat bar underneath. Status such as "Thinking" or "That cell is taken" uses that same one-line slot. A long message is cut with an ellipsis.

Forfeit stays on the card for the whole match. It is disabled when the round is over, so the card does not jump. It is not shown on the share-code screen.

## Forfeit

![Forfeit confirmation](screenshots/forfeit.png)

Forfeit opens a confirm dialog. **Keep playing** is the safe action. **Forfeit** ends the round as a loss. Escape and the backdrop dismiss it without forfeiting.

## Result

![You lose](screenshots/you-lose.png)

A winning line is drawn across the three cells before this panel appears. Forfeit has no line, so the panel shows immediately. The panel has its own background: neutral charcoal for a win, a dark red for a loss. **Go again** starts another round and keeps the tally. **New game** clears the tally. **Home** leaves the match.

## Host a match

![Host a match](screenshots/host-lobby.png)

Route: `#/room/:code`

The host sees the six-digit code, a QR that opens the same room, and Share. The code, QR, and Start button keep their space while they load, so the screen does not jump. The status line says the opponent has not joined yet. When both players are in the room it changes to both players ready, and Start turns on. The match stays in the lobby until the host presses it. Forfeit is hidden here. Home returns to the start screen.

When the match starts, this screen becomes the same board used against the AI. Both players read one server deadline. The server ends the turn when that deadline arrives, and each browser shifts its own clock to match, so the countdown and the turn change together.

## Where the data lives

A room is one Convex document: a code, timestamps, the game blob, and the id of the scheduled job that will expire the current turn. The game blob holds the players, the marks, whose turn it is, the winner, and `turnDeadline`. A place, a start, a forfeit, or a timeout cancels the previous job and schedules the next deadline. A job that wakes up after the deadline has already changed does nothing.

The W/L series is kept in the browser, not in Convex. Go again for an online room stores it in `sessionStorage` so the rematch can restore it.

## Deploy

`npm run deploy` pushes the Convex functions to production and then uploads the built site. The public site is [https://upbeat-goldfinch-934.convex.site](https://upbeat-goldfinch-934.convex.site). Local `npm run dev` talks to the dev deployment, which is a different database from production.
