import { describe, expect, it } from 'vitest';
import { chooseComputerAction, getValidActions } from './ComputerPlayer';
import { doNextAction, enqueueAction, getInitialGameState } from './GameActions';
import { GameState } from './GameModel';
import { SCENARIOS } from './ui/scenarios';

describe('getValidActions', () => {
  it('includes every empty square for each type of piece in hand', () => {
    const game = getInitialGameState();
    expect(getValidActions(game)).toHaveLength(game.boardSize ** 2);

    const playerHoldings = { ...game.playerHoldings, A: { small: 1, large: 1 } };
    expect(getValidActions({ ...game, playerHoldings })).toHaveLength(2 * game.boardSize ** 2);
  });

  it('includes only graduations while a decision is pending', () => {
    const actions = getValidActions(SCENARIOS['choose-any']!.createGame());
    expect(new Set(actions.map(({ type }) => type))).toEqual(
      new Set(['graduateLine', 'graduateSinglePiece']),
    );
  });

  it('is empty once the game is over', () => {
    const { boardSize, board, playerHoldings, decision } = getInitialGameState();
    const game: GameState = {
      boardSize,
      board,
      playerHoldings,
      decision,
      actionQueue: [],
      completed: true,
      winner: 'tie',
    };
    expect(getValidActions(game)).toEqual([]);
    expect(() => chooseComputerAction(game)).toThrow();
  });
});

describe('chooseComputerAction', () => {
  it('can choose any of the valid actions', () => {
    const game = getInitialGameState();
    const actions = getValidActions(game);
    expect(chooseComputerAction(game, () => 0)).toEqual(actions[0]);
    expect(chooseComputerAction(game, () => 0.9999)).toEqual(actions.at(-1));
  });
});

describe('scenarios', () => {
  it.each(Object.keys(SCENARIOS))('%s can be played with random moves', (key) => {
    let game = SCENARIOS[key]!.createGame();
    for (let i = 0; i < 200 && !game.completed; i++) {
      if (game.actionQueue.length === 0) game = enqueueAction(game, chooseComputerAction(game));
      game = doNextAction(game);
    }
  });

  it('four-in-a-row offers two overlapping lines after filling the gap', () => {
    const game = SCENARIOS['four-in-a-row']!.createGame();
    const location = { x: 2, y: 2 };
    const action = { type: 'placePiece', player: 'A', pieceType: 'small', location } as const;
    const row = (xs: number[]) => ({ pieces: xs.map((x) => ({ x, y: 2 })) });
    expect(doNextAction(enqueueAction(game, action)).decision?.candidates).toEqual([
      row([0, 1, 2]),
      row([1, 2, 3]),
    ]);
  });

  it.each(['choose-line', 'choose-any', 'computer-chooses'])('%s starts with a decision', (key) => {
    const candidates = SCENARIOS[key]!.createGame().decision?.candidates;
    expect(candidates?.length).toBeGreaterThan(1);
  });
});
