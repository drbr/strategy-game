import { describe, expect, it } from 'vitest';
import { GameState } from '../GameModel';
import { SCENARIOS, drawGame } from '../ui/scenarios';
import { FastGame, ONGOING } from './FastGame';
import { SearchOptions, search } from './mcts';
import { createRandom } from './random';

const run = (game: GameState, options: SearchOptions = {}) =>
  search(FastGame.from(game), { simulations: 2000, random: createRandom(1), ...options });

function playOn(game: GameState, action: number): FastGame {
  const fast = FastGame.from(game);
  fast.play(action);
  return fast;
}

/** Whether the player whose turn it is could win with a single action */
function canWinNow(game: FastGame): boolean {
  return game.getActions().some((action) => {
    const next = new FastGame();
    next.copyFrom(game);
    next.play(action);
    return next.outcome === game.turn;
  });
}

describe('search', () => {
  it('wins when it can, without needing any simulations', () => {
    const game = SCENARIOS['win']!.createGame();
    const { action, value, simulations } = run(game);
    expect(playOn(game, action).outcome).toBe(0);
    expect(value).toBe(1);
    expect(simulations).toBe(0);
  });

  it('stops the other player from winning', () => {
    // B has two large pieces next to each other at the edge, and another in hand
    const game = drawGame(['......', '......', 'BB....', '......', '....a.', '.....a'], {
      largeInHand: { B: 1 },
    });
    const unblocked = FastGame.from(game);
    unblocked.turn = 1;
    expect(canWinNow(unblocked)).toBe(true);

    const next = playOn(game, run(game).action);
    expect(next.outcome).toBe(ONGOING);
    expect(canWinNow(next)).toBe(false);
  });

  it.each(['choose-line', 'choose-any', 'computer-chooses', 'computer-graduates-one'])(
    'chooses a valid graduation in %s',
    (key) => {
      const game = SCENARIOS[key]!.createGame();
      const { action, value } = run(game, { simulations: 300 });
      expect(FastGame.from(game).getActions()).toContain(action);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    },
  );

  it('always does the same thing with the same random numbers', () => {
    const game = SCENARIOS['bumps']!.createGame();
    expect(run(game)).toEqual(run(game));
  });

  it('does not change the game', () => {
    const game = FastGame.from(SCENARIOS['bumps']!.createGame());
    const before = new FastGame();
    before.copyFrom(game);
    search(game, { simulations: 100 });
    expect(game).toEqual(before);
  });

  it('stops when the time is up', () => {
    const start = performance.now();
    const { simulations } = run(SCENARIOS['bumps']!.createGame(), {
      ms: 50,
      simulations: Infinity,
    });
    expect(performance.now() - start).toBeLessThan(500);
    expect(simulations).toBeGreaterThan(0);
  });

  it('needs a limit, and a game that is not over', () => {
    const game = FastGame.from(SCENARIOS['bumps']!.createGame());
    expect(() => search(game, {})).toThrow();
    game.outcome = 0;
    expect(() => search(game, { simulations: 1 })).toThrow();
  });
});
