# infinitictactoe

Play at [https://upbeat-goldfinch-934.convex.site](https://upbeat-goldfinch-934.convex.site).

A 3 by 3 tic-tac-toe game. Each player keeps three marks. The fourth placement removes that player's oldest mark first, and the mark about to disappear is dimmer. Three in a row wins.

Each turn lasts 5 seconds. If the time runs out, that turn is skipped. Finished rounds add to a W and L tally beside the turn counter. **Go again** keeps the tally. **New game** starts it over.

## Play

- **Play vs AI** works with no account. Easy and Hard search locally. Generative downloads a small model to this device the first time, then falls back to Hard if it cannot answer.
- **Play vs Player** hosts a room. Share the code or the QR with the other player, then start. On one computer, join from a private window so the two tabs are different players.

## Run locally

```bash
npm install
cp .env.example .env
npm run dev
```

Solo play works with an empty `VITE_CONVEX_URL`. Online rooms need the Convex URL from `npx convex dev`.

```bash
npm test
npm run build
```

## Deploy

```bash
npm run deploy
```

That pushes the Convex backend and publishes the site. The live app is [https://upbeat-goldfinch-934.convex.site](https://upbeat-goldfinch-934.convex.site).
