import { FastGame, ONGOING } from './FastGame';
import { SearchOptions, search } from './mcts';

/** Chooses an action for the player whose turn it is */
export type ArenaPlayer = (game: FastGame, random: () => number) => number;

const randomPlayer: ArenaPlayer = (game, random) => game.getRandomAction(random);

/** Wins if it can, and doesn't let the other player win on their next action. Otherwise random. */
const carefulPlayer: ArenaPlayer = (game, random) => {
  const player = game.turn;
  const getNext = (from: FastGame, action: number) => {
    const next = new FastGame();
    next.copyFrom(from);
    next.play(action);
    return next;
  };
  const actions = game.getActions();
  const safeActions: number[] = [];
  for (const action of actions) {
    const next = getNext(game, action);
    if (next.outcome === player) return action;
    if (next.outcome !== ONGOING) continue;
    const canLose =
      next.turn !== player &&
      next.getActions().some((reply) => getNext(next, reply).outcome === 1 - player);
    if (!canLose) safeActions.push(action);
  }
  const choices = safeActions.length > 0 ? safeActions : actions;
  return choices[Math.floor(random() * choices.length)]!;
};

const SEARCH_OPTIONS = ['ms', 'simulations', 'exploration', 'maxRolloutMoves'] as const;

/** Creates a player from text like "random", "careful" or "mcts:ms=100,exploration=2". */
export function createPlayer(description: string): ArenaPlayer {
  const [name, settings] = description.split(':');
  if (name === 'random') return randomPlayer;
  if (name === 'careful') return carefulPlayer;
  if (name !== 'mcts') throw new Error(`Unknown player "${name}"`);

  const options: SearchOptions = {};
  for (const setting of settings?.split(',') ?? []) {
    const [key, value] = setting.split('=');
    const option = SEARCH_OPTIONS.find((known) => known === key);
    if (!option || !Number.isFinite(Number(value))) throw new Error(`Unknown setting "${setting}"`);
    options[option] = Number(value);
  }
  return (game, random) => search(game, { ...options, random }).action;
}
