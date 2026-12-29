import { describe, expect, it } from 'vitest';
import { WINNING_ROW_SIZE } from './Defaults';
import {
  doNextAction,
  enqueueAction,
  getAdacentPieceLinesOnBoard,
  getInitialGameState,
  isGraduateLineActionValid,
  isPlacePieceActionValid,
  validateAdjacentPieceLine,
} from './GameActions';
import { Coordinate, GameAction, GameState, Piece, Player } from './GameModel';

const PIECES = {
  '.': null,
  a: { type: 'small', owner: 'A' },
  A: { type: 'large', owner: 'A' },
  b: { type: 'small', owner: 'B' },
  B: { type: 'large', owner: 'B' },
} satisfies Record<string, Piece | null>;

function pieceFromChar(char: string): Piece | null {
  if (!(char in PIECES)) throw new Error(`Unknown piece character: ${char}`);
  return PIECES[char as keyof typeof PIECES];
}

/** Each string is `board[x]`; lowercase is a small piece, uppercase is large, "." is empty. */
function gameWithBoard(...rows: string[]): GameState {
  return {
    boardSize: rows.length,
    board: rows.map((row) => [...row].map(pieceFromChar)),
    playerHoldings: { A: { small: 0, large: 0 }, B: { small: 0, large: 0 } },
    actionQueue: [],
    decision: null,
    completed: false,
    nextTurn: 'A',
  };
}

/** Shorthand for a list of coordinates, each given as `[x, y]`. */
function coords(...pairs: [number, number][]): Coordinate[] {
  return pairs.map(([x, y]) => ({ x, y }));
}

/** The same game, but finished. */
function completedGame(game: GameState): GameState {
  const { board, boardSize, playerHoldings, actionQueue, decision } = game;
  return { board, boardSize, playerHoldings, actionQueue, decision, completed: true, winner: 'A' };
}

const FULL_BOARD = gameWithBoard('aaaa', 'aaaa', 'aaaa', 'aaaa');

describe('getInitialGameState', () => {
  it('starts with player A to move and all pieces small and in hand', () => {
    expect(getInitialGameState(6, 8)).toMatchObject({
      boardSize: 6,
      completed: false,
      nextTurn: 'A',
      actionQueue: [],
      playerHoldings: { A: { small: 8, large: 0 }, B: { small: 8, large: 0 } },
    });
  });

  it('creates an empty board whose rows are independent', () => {
    const { board } = getInitialGameState(3, 8);
    expect(board).toEqual([
      [null, null, null],
      [null, null, null],
      [null, null, null],
    ]);

    board[0]![1] = PIECES.a;
    expect(board).toEqual([
      [null, PIECES.a, null],
      [null, null, null],
      [null, null, null],
    ]);
  });
});

describe('enqueueAction', () => {
  const first: GameAction = {
    type: 'placePiece',
    player: 'A',
    piece: { type: 'small', owner: 'A' },
    location: { x: 0, y: 0 },
  };
  const second: GameAction = {
    type: 'graduateLine',
    player: 'B',
    pieces: coords([0, 0], [0, 1], [0, 2]),
  };

  it('adds actions to the end of the queue, leaving the rest of the state alone', () => {
    const game = getInitialGameState(3, 8);
    const result = enqueueAction(enqueueAction(game, first), second);
    expect(result).toEqual({ ...game, actionQueue: [first, second] });
  });

  it('does not modify the original state', () => {
    const game = getInitialGameState(3, 8);
    enqueueAction(game, first);
    expect(game.actionQueue).toEqual([]);
  });
});

describe('getAdacentPieceLinesOnBoard', () => {
  it.each([
    { name: 'along y', rows: ['aaa', '...', '...'], line: coords([0, 0], [0, 1], [0, 2]) },
    { name: 'along x', rows: ['a..', 'a..', 'a..'], line: coords([0, 0], [1, 0], [2, 0]) },
    { name: 'on the diagonal', rows: ['a..', '.a.', '..a'], line: coords([0, 0], [1, 1], [2, 2]) },
    {
      name: 'on the anti-diagonal',
      rows: ['..a', '.a.', 'a..'],
      line: coords([0, 2], [1, 1], [2, 0]),
    },
  ])('finds a line $name', ({ rows, line }) => {
    expect(getAdacentPieceLinesOnBoard(gameWithBoard(...rows), 'A')).toEqual([line]);
  });

  it('returns overlapping lines separately', () => {
    const game = gameWithBoard('aaaa', '....', '....', '....');
    expect(getAdacentPieceLinesOnBoard(game, 'A')).toEqual([
      coords([0, 0], [0, 1], [0, 2]),
      coords([0, 1], [0, 2], [0, 3]),
    ]);
  });

  it('finds every line on a full board', () => {
    // 8 along each axis, and 4 on each diagonal
    expect(getAdacentPieceLinesOnBoard(FULL_BOARD, 'A')).toHaveLength(24);
  });

  it("does not match lines broken by a gap or an opponent's piece", () => {
    expect(getAdacentPieceLinesOnBoard(gameWithBoard('aba', '...', 'a.a'), 'A')).toEqual([]);
  });

  it('only returns lines owned by the given player', () => {
    const game = gameWithBoard('aaa', '...', 'bbb');
    expect(getAdacentPieceLinesOnBoard(game, 'B')).toEqual([coords([2, 0], [2, 1], [2, 2])]);
  });

  it('matches lines that mix small and large pieces', () => {
    const game = gameWithBoard('aAa', '...', '...');
    expect(getAdacentPieceLinesOnBoard(game, 'A')).toEqual([coords([0, 0], [0, 1], [0, 2])]);
  });

  it('returns nothing on a board smaller than the winning row size', () => {
    const size = WINNING_ROW_SIZE - 1;
    const game = gameWithBoard(...Array.from({ length: size }, () => 'a'.repeat(size)));
    expect(getAdacentPieceLinesOnBoard(game, 'A')).toEqual([]);
  });
});

describe('validateAdjacentPieces', () => {
  it('accepts every line found by getAdacentPieceLinesOnBoard', () => {
    for (const line of getAdacentPieceLinesOnBoard(FULL_BOARD, 'A')) {
      expect(validateAdjacentPieceLine(FULL_BOARD, line)).toEqual({
        player: 'A',
        small: 3,
        large: 0,
      });
    }
  });

  it('counts each type, with the pieces in any order', () => {
    const game = gameWithBoard('..b', '.B.', 'b..');
    expect(validateAdjacentPieceLine(game, coords([1, 1], [2, 0], [0, 2]))).toEqual({
      player: 'B',
      small: 2,
      large: 1,
    });
  });

  it('does not reorder the array it is given', () => {
    const pieces = coords([0, 2], [0, 0], [0, 1]);
    validateAdjacentPieceLine(FULL_BOARD, pieces);
    expect(pieces).toEqual(coords([0, 2], [0, 0], [0, 1]));
  });

  it('accepts a single piece as a line with itself', () => {
    const game = gameWithBoard('.A', '..');
    expect(validateAdjacentPieceLine(game, coords([0, 1]))).toEqual({
      player: 'A',
      small: 0,
      large: 1,
    });
  });

  it.each([
    { name: 'no pieces', pieces: coords() },
    { name: 'a gap', pieces: coords([0, 0], [0, 1], [0, 3]) },
    { name: 'evenly spaced gaps', pieces: coords([0, 0], [0, 2]) },
    { name: 'a bend', pieces: coords([0, 0], [0, 1], [1, 1]) },
    { name: 'a repeated piece', pieces: coords([0, 0], [0, 0], [0, 1]) },
    { name: 'a location off the board', pieces: coords([0, 2], [0, 3], [0, 4]) },
  ])('rejects $name', ({ pieces }) => {
    expect(validateAdjacentPieceLine(FULL_BOARD, pieces)).toBe(false);
  });

  it.each(['aba', 'aab', 'aa.', '.aa'])('rejects the row %s', (row) => {
    const game = gameWithBoard(row, '...', '...');
    expect(validateAdjacentPieceLine(game, coords([0, 0], [0, 1], [0, 2]))).toBe(false);
  });
});

describe('isPlacePieceActionValid', () => {
  /** Player A has one small piece and no large ones; only (0, 0) and (0, 1) are occupied. */
  const game: GameState = {
    ...gameWithBoard('ab.', '...', '...'),
    playerHoldings: { A: { small: 1, large: 0 }, B: { small: 0, large: 1 } },
  };

  const canPlace = (state: GameState, piece: Piece, x: number, y: number) =>
    isPlacePieceActionValid(state, {
      type: 'placePiece',
      player: piece.owner,
      piece,
      location: { x, y },
    });

  const smallA: Piece = { type: 'small', owner: 'A' };

  it.each<Piece>([smallA, { type: 'large', owner: 'B' }])(
    'accepts a $type piece that player $owner holds, on an empty space',
    (piece) => {
      expect(canPlace(game, piece, 2, 2)).toBe(true);
    },
  );

  it.each<Piece>([
    { type: 'large', owner: 'A' },
    { type: 'small', owner: 'B' },
  ])('rejects a $type piece that player $owner does not hold', (piece) => {
    expect(canPlace(game, piece, 2, 2)).toBe(false);
  });

  it.each([
    [0, 0],
    [0, 1],
  ])('rejects the occupied space (%i, %i)', (x, y) => {
    expect(canPlace(game, smallA, x, y)).toBe(false);
  });

  it.each([
    [-1, 0],
    [0, -1],
    [3, 0],
    [0, 3],
  ])('rejects (%i, %i), which is off the board', (x, y) => {
    expect(canPlace(game, smallA, x, y)).toBe(false);
  });

  it('rejects any placement once the game is over', () => {
    expect(canPlace(completedGame(game), smallA, 2, 2)).toBe(false);
  });
});

describe('isGraduateLineActionValid', () => {
  const SIZE = WINNING_ROW_SIZE;

  const canGraduate = (game: GameState, player: Player, pieces: Coordinate[]) =>
    isGraduateLineActionValid(game, { type: 'graduateLine', player, pieces });

  /** A board with `row` at x = 0, and every other space empty. */
  const gameWithRow = (row: string) =>
    gameWithBoard(row, ...Array.from({ length: row.length - 1 }, () => '.'.repeat(row.length)));

  /** The first `length` locations at x = 0. */
  const rowOf = (length: number): Coordinate[] => Array.from({ length }, (_, y) => ({ x: 0, y }));

  it.each([
    { name: 'all small pieces', row: 'a'.repeat(SIZE) },
    { name: 'one large piece, listed first', row: 'A' + 'a'.repeat(SIZE - 1) },
    { name: 'one large piece, listed last', row: 'a'.repeat(SIZE - 1) + 'A' },
    { name: 'only one small piece', row: 'A'.repeat(SIZE - 1) + 'a' },
  ])('accepts a line with $name', ({ row }) => {
    expect(canGraduate(gameWithRow(row), 'A', rowOf(SIZE))).toBe(true);
  });

  it('rejects a line with no small pieces', () => {
    expect(canGraduate(gameWithRow('A'.repeat(SIZE)), 'A', rowOf(SIZE))).toBe(false);
  });

  it('rejects a line owned by the other player', () => {
    expect(canGraduate(gameWithRow('a'.repeat(SIZE)), 'B', rowOf(SIZE))).toBe(false);
  });

  it('rejects the right number of pieces if they are not a line', () => {
    const game = gameWithRow('a'.repeat(SIZE + 1));
    game.board[1]![SIZE] = PIECES.a;
    const pieces = [...rowOf(SIZE - 1), { x: 1, y: SIZE }];
    expect(canGraduate(game, 'A', pieces)).toBe(false);
  });

  it.each([0, 1, SIZE - 1, SIZE + 1])('rejects a line of %i pieces', (length) => {
    expect(canGraduate(gameWithRow('a'.repeat(SIZE + 1)), 'A', rowOf(length))).toBe(false);
  });

  it('rejects any graduation once the game is over', () => {
    const game = completedGame(gameWithRow('a'.repeat(SIZE)));
    expect(canGraduate(game, 'A', rowOf(SIZE))).toBe(false);
  });
});

describe('doNextAction', () => {
  it('returns the game unchanged when the queue is empty', () => {
    const game = getInitialGameState(3, 8);
    expect(doNextAction(game)).toBe(game);
  });

  // placePiece and graduate don't have implementations yet
  it.todo('performs a placePiece action');
  it.todo('performs a graduate action');
});
