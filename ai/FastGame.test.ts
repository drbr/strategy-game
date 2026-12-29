import { describe, expect, it } from 'vitest';
import { getValidActions } from '../ComputerPlayer';
import { doNextAction, enqueueAction, getInitialGameState } from '../GameActions';
import { GameAction, GameState } from '../GameModel';
import { SCENARIOS } from '../ui/scenarios';
import { ACTION_COUNT, FastGame, toGameAction } from './FastGame';
import { createRandom } from './random';

/** Does an action, and whatever has to happen before the next player can act. */
function play(game: GameState, action: GameAction): GameState {
  let result = doNextAction(enqueueAction(game, action));
  while (!result.completed && result.actionQueue.length > 0) result = doNextAction(result);
  return { ...result, actionQueue: [] };
}

const sortActions = (actions: GameAction[]) => actions.map((action) => JSON.stringify(action)).sort();

/** Plays random moves with both sets of rules, and checks that they always agree. */
function comparePlaying(start: GameState, random: () => number, maxMoves: number) {
  let game = start;
  const fast = FastGame.from(start);
  const seen = { graduations: 0, choices: 0, completed: false };

  for (let i = 0; i < maxMoves && !game.completed; i++) {
    const actions = fast.getActions();
    const gameActions = actions.map((action) => toGameAction(action, fast.turn));
    expect(sortActions(gameActions)).toEqual(sortActions(getValidActions(game)));

    const index = Math.floor(random() * actions.length);
    const action = gameActions[index]!;
    if (game.decision) seen.choices++;
    if (action.type !== 'placePiece') seen.graduations++;
    game = play(game, action);
    fast.play(actions[index]!);

    // Whose turn it is doesn't matter once the game is over
    const expected = FastGame.from(game);
    if (game.completed) expected.turn = fast.turn;
    expect(fast).toEqual(expected);
  }
  return { ...seen, completed: game.completed };
}

describe('FastGame', () => {
  it('has the same rules as GameActions', () => {
    const random = createRandom(1);
    const games = Array.from({ length: 60 }, () =>
      comparePlaying(getInitialGameState(), random, 1000),
    );
    // Make sure that the games were varied enough to mean something
    expect(games.every(({ completed }) => completed)).toBe(true);
    expect(games.some(({ choices }) => choices > 0)).toBe(true);
    expect(games.some(({ graduations }) => graduations > 0)).toBe(true);
  });

  it.each(Object.keys(SCENARIOS))('has the same rules starting from %s', (key) => {
    const random = createRandom(2);
    for (let i = 0; i < 5; i++) comparePlaying(SCENARIOS[key]!.createGame(), random, 1000);
  });

  it('finds the same tie as GameActions', () => {
    const start = SCENARIOS['tie']!.createGame();
    const isTie = (game: GameState) => game.completed && game.winner === 'tie';
    const ties = getValidActions(start).filter((action) => isTie(play(start, action)));
    expect(ties.length).toBeGreaterThan(0);

    const fast = FastGame.from(start);
    const fastTies = fast.getActions().filter((action) => {
      const next = new FastGame();
      next.copyFrom(fast);
      next.play(action);
      return next.outcome === FastGame.from(play(start, ties[0]!)).outcome;
    });
    expect(sortActions(fastTies.map((action) => toGameAction(action, fast.turn)))).toEqual(
      sortActions(ties),
    );
  });

  it('chooses random actions that are valid, including every one of them', () => {
    const random = createRandom(3);
    for (const key of ['bumps', 'choose-any']) {
      const game = FastGame.from(SCENARIOS[key]!.createGame());
      const chosen = new Set(Array.from({ length: 5000 }, () => game.getRandomAction(random)));
      expect([...chosen].sort((a, b) => a - b)).toEqual(game.getActions());
    }
  });

  it('numbers every action differently', () => {
    const actions = Array.from({ length: ACTION_COUNT }, (_, i) => toGameAction(i, 0));
    expect(new Set(sortActions(actions)).size).toBe(ACTION_COUNT);
  });

  it('does not accept a state with unfinished actions', () => {
    const game = getInitialGameState();
    const [action] = getValidActions(game);
    expect(() => FastGame.from(enqueueAction(game, action!))).toThrow();
  });
});
