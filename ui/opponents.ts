import type { SearchRequest } from '../ai/search.worker';
import { chooseComputerAction } from '../ComputerPlayer';
import { GameAction, GameState } from '../GameModel';
import { COMPUTER_THINKING_MS, EASY_SIMULATIONS, HARD_SEARCH_MS } from './motion';

/** The signal means that the action isn't needed any more. */
export type ChooseAction = (game: GameState, signal: AbortSignal) => Promise<GameAction>;

const chooseRandomly: ChooseAction = async (game) => chooseComputerAction(game);

/** Makes an opponent that chooses instantly look like it's thinking. */
const withPause =
  (chooseAction: ChooseAction): ChooseAction =>
  async (game, signal) => {
    const pause = new Promise((resolve) => window.setTimeout(resolve, COMPUTER_THINKING_MS));
    const [action] = await Promise.all([chooseAction(game, signal), pause]);
    return action;
  };

let searchWorker: Worker | null = null;

/** Searches in the background, so that it doesn't interrupt any animations. */
const createSearch = (limits: SearchRequest['limits']): ChooseAction => (game, signal) =>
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
    worker.postMessage({ game, limits } satisfies SearchRequest);
  });

/** What the human can play against, by key */
export const OPPONENTS: Record<string, { name: string; chooseAction: ChooseAction }> = {
  random: { name: 'Random', chooseAction: withPause(chooseRandomly) },
  easy: {
    name: 'Monte Carlo (easy)',
    chooseAction: withPause(createSearch({ simulations: EASY_SIMULATIONS })),
  },
  hard: { name: 'Monte Carlo (hard)', chooseAction: createSearch({ ms: HARD_SEARCH_MS }) },
};

export const DEFAULT_OPPONENT = 'easy';
