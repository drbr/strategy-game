import { GameState } from '../GameModel';
import { FastGame, toGameAction } from './FastGame';
import { search } from './mcts';

export type SearchRequest = { game: GameState; ms: number };

/** Runs searches in the background. It replies to each `SearchRequest` with a `GameAction`. */
self.onmessage = ({ data }: MessageEvent<SearchRequest>) => {
  const game = FastGame.from(data.game);
  const { action } = search(game, { ms: data.ms });
  self.postMessage(toGameAction(action, game.turn));
};
