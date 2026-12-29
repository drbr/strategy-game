import { GameState } from '../GameModel';
import { FastGame, toGameAction } from './FastGame';
import { SearchOptions, search } from './mcts';

export type SearchRequest = {
  game: GameState;
  limits: Pick<SearchOptions, 'ms' | 'simulations'>;
};

/** Runs searches in the background. It replies to each `SearchRequest` with a `GameAction`. */
self.onmessage = ({ data }: MessageEvent<SearchRequest>) => {
  const game = FastGame.from(data.game);
  const { action } = search(game, data.limits);
  self.postMessage(toGameAction(action, game.turn));
};
