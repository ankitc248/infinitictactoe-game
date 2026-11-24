import { chooseSearchMove, type ChosenMove, type Strength } from "../../shared/ai/search"
import type { GameBlob, Symbol } from "../../shared/rules/read"

self.onmessage = (event: MessageEvent<{ game: GameBlob; symbol: Symbol; strength: Strength }>) => {
  const { game, symbol, strength } = event.data
  const move: ChosenMove = chooseSearchMove(game, symbol, strength)
  self.postMessage(move)
}
