# infinitictactoe

Infinite tic-tac-toe. Each player keeps three marks. The fourth placement removes that player's oldest mark, then three adjacent marks in a line wins.

Solo play, including the search opponent, works with no accounts and no backend. The generative opponent is a small model that downloads to the phone the first time you choose it. Online rooms use Convex, and that URL is left blank until you add it.

## Run

```bash
npm install
npm test
npm run dev
```

Open the printed local URL. Play vs AI works immediately.

## Fill in later

Copy `.env.example` to `.env` if you do not already have one.

`VITE_CONVEX_URL` — from `npx convex dev` after you sign in to Convex. Until this is set, Create room and Join explain that online play is waiting on it.

The local model id lives in `shared/ai/model` via `LOCAL_MODEL_ID` in `shared/ai/prompt.ts`. The default is `Qwen2.5-0.5B-Instruct-q4f16_1-MLC`. The first generative game downloads the weights into the browser. They are not part of the service-worker cache.

## Online setup, when you are ready

```bash
npx convex dev
```

Paste the deployment URL into `.env`, then restart `npm run dev`. Convex generates `convex/_generated` on that first run. The room document stores the whole match in a `game` JSON blob.

## Checks

```bash
npm test
npm run build
```
