import type { SearchRequest } from '../ai/search.worker';
import { chooseComputerAction } from '../ComputerPlayer';
import { GameAction, GameState } from '../GameModel';
import { COMPUTER_THINKING_MS } from './motion';

/** The signal means that the action isn't needed any more. */
export type ChooseAction = (game: GameState, signal: AbortSignal) => Promise<GameAction>;

/** The search finishes a bit early, so that it doesn't delay the computer's move */
const SEARCH_MS = Math.max(100, COMPUTER_THINKING_MS - 100);

let searchWorker: Worker | null = null;

/** Searches in the background, so that it doesn't interrupt any animations. */
const chooseWithSearch: ChooseAction = (game, signal) =>
  new Promise((resolve, reject) => {
    const worker = (searchWorker ??= new Worker(new URL('../ai/search.worker.ts', import.meta.url), {
      type: 'module',
    }));
    const replaceWorker = () => {
      worker.terminate();
      searchWorker = null;
    };
    worker.onmessage = ({ data }: MessageEvent<GameAction>) => {
      signal.removeEventListener('abort', replaceWorker);
      resolve(data);
    };
    worker.onerror = ({ message }) => {
      replaceWorker();
      reject(new Error(`The search failed: ${message}`));
    };
    // A search can't be interrupted, so the next one needs a new worker
    signal.addEventListener('abort', replaceWorker, { once: true });
    worker.postMessage({ game, ms: SEARCH_MS } satisfies SearchRequest);
  });

/** What the human can play against, by key */
export const OPPONENTS: Record<string, { name: string; chooseAction: ChooseAction }> = {
  random: { name: 'Random', chooseAction: async (game) => chooseComputerAction(game) },
  mcts: { name: 'Monte Carlo Tree Search', chooseAction: chooseWithSearch },
};

export const DEFAULT_OPPONENT = 'mcts';
