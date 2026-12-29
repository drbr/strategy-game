import { describe, expect, it, vi } from 'vitest';
import { BOARD_SIZE, PIECE_COUNT, WINNING_ROW_SIZE } from './Defaults';
import {
  doNextAction,
  enqueueAction,
  getAdacentPieceLinesOnBoard,
  getAllPiecesOnBoardForPlayer,
  getBumps,
  getInitialGameState,
  isGraduateLineActionValid,
  isGraduateSinglePieceActionValid,
  isPlacePieceActionValid,
  isPlayerWin,
  validateAdjacentPieceLine,
} from './GameActions';
import { Coordinate, GameAction, GameState, Piece, Player } from './GameModel';

/**
 * The boards in these tests are drawn for these values, so they're fixed here. This replaces
 * Defaults.ts for the code under test too, so changing the real values doesn't affect the tests.
 */
vi.mock('./Defaults', () => ({ BOARD_SIZE: 6, PIECE_COUNT: 8, WINNING_ROW_SIZE: 3 }));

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

/** The same game, but waiting for the current player to choose a graduation. */
function decidingGame(game: GameState): GameState {
  return {
    ...game,
    decision: { type: 'chooseGraduationCandidate', candidates: ['singlePiece'] },
  };
}

const FULL_BOARD = gameWithBoard('aaaa', 'aaaa', 'aaaa', 'aaaa');

describe('getInitialGameState', () => {
  it('starts with player A to move and all pieces small and in hand', () => {
    expect(getInitialGameState()).toMatchObject({
      boardSize: BOARD_SIZE,
      completed: false,
      nextTurn: 'A',
      actionQueue: [],
      decision: null,
      playerHoldings: {
        A: { small: PIECE_COUNT, large: 0 },
        B: { small: PIECE_COUNT, large: 0 },
      },
    });
  });

  it('creates an empty board whose rows are independent', () => {
    const { board } = getInitialGameState();
    const emptyRow = Array.from({ length: BOARD_SIZE }, () => null);
    expect(board).toEqual(Array.from({ length: BOARD_SIZE }, () => emptyRow));

    board[0]![1] = PIECES.a;
    expect(board[0]![1]).toEqual(PIECES.a);
    expect(board.slice(1)).toEqual(Array.from({ length: BOARD_SIZE - 1 }, () => emptyRow));
  });
});

describe('enqueueAction', () => {
  const first: GameAction = {
    type: 'placePiece',
    player: 'A',
    pieceType: 'small',
    location: { x: 0, y: 0 },
  };
  const second: GameAction = {
    type: 'graduateLine',
    player: 'B',
    pieces: coords([0, 0], [0, 1], [0, 2]),
  };

  it('adds actions to the end of the queue, leaving the rest of the state alone', () => {
    const game = getInitialGameState();
    const result = enqueueAction(enqueueAction(game, first), second);
    expect(result).toEqual({ ...game, actionQueue: [first, second] });
  });

  it('does not modify the original state', () => {
    const game = getInitialGameState();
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

describe('validateAdjacentPieceLine', () => {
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
      pieceType: piece.type,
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

  it('rejects any placement while a decision is pending', () => {
    expect(canPlace(decidingGame(game), smallA, 2, 2)).toBe(false);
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

/** Player A has all 8 pieces on the board, with no lines. The large one is at (0, 0). */
const ALL_ON_BOARD = gameWithBoard('A.a.a.', '......', 'a.a.a.', '......', 'a.a..b', '......');

describe('getAllPiecesOnBoardForPlayer', () => {
  it("returns the location and type of only the given player's pieces", () => {
    expect(getAllPiecesOnBoardForPlayer(gameWithBoard('a.b', '...', '.A.'), 'A')).toEqual([
      { location: { x: 0, y: 0 }, pieceType: 'small' },
      { location: { x: 2, y: 1 }, pieceType: 'large' },
    ]);
  });
});

describe('getBumps', () => {
  it('returns where each piece would go, without bumping it', () => {
    const game = gameWithBoard('.a..', 'bB..', '..b.', '....');
    const before = structuredClone(game);
    const location = { x: 1, y: 2 };
    // The large piece at (1, 1) is blocked, and wouldn't be bumped by a small one anyway
    expect(getBumps(game, { pieceType: 'small', location })).toEqual([
      { piece: PIECES.b, from: { x: 2, y: 2 }, to: { x: 3, y: 2 } },
      { piece: PIECES.a, from: { x: 0, y: 1 }, to: null },
    ]);
    expect(game).toEqual(before);
  });

  it('leaves out pieces that are blocked', () => {
    const game = gameWithBoard('.Bb.', '....', '....', '....');
    expect(getBumps(game, { pieceType: 'large', location: { x: 0, y: 0 } })).toEqual([]);
  });
});

describe('isGraduateSinglePieceActionValid', () => {
  const canGraduate = (game: GameState, player: Player, x: number, y: number) =>
    isGraduateSinglePieceActionValid(game, {
      type: 'graduateSinglePiece',
      player,
      singlePiece: { x, y },
    });

  it('accepts any piece when all of them are on the board', () => {
    const pieces = getAllPiecesOnBoardForPlayer(ALL_ON_BOARD, 'A');
    expect(pieces).toHaveLength(PIECE_COUNT);
    for (const { location } of pieces) {
      expect(canGraduate(ALL_ON_BOARD, 'A', location.x, location.y)).toBe(true);
    }
  });

  it.each([
    { name: 'an empty space', x: 1, y: 1 },
    { name: "the other player's piece", x: 4, y: 5 },
    { name: 'a location off the board', x: 6, y: 0 },
  ])('rejects $name', ({ x, y }) => {
    expect(canGraduate(ALL_ON_BOARD, 'A', x, y)).toBe(false);
  });

  it('rejects a piece if not all of them are on the board', () => {
    expect(canGraduate(ALL_ON_BOARD, 'B', 4, 5)).toBe(false);
  });

  it('rejects any graduation once the game is over', () => {
    expect(canGraduate(completedGame(ALL_ON_BOARD), 'A', 0, 0)).toBe(false);
  });
});

describe('isPlayerWin', () => {
  it('is true only for the player with a line of large pieces', () => {
    const game = gameWithBoard('AAA', '...', 'bb.');
    expect(isPlayerWin(game, 'A')).toBe(true);
    expect(isPlayerWin(game, 'B')).toBe(false);
  });

  it('is false for a line that is not all large', () => {
    expect(isPlayerWin(gameWithBoard('AaA', '...', '...'), 'A')).toBe(false);
  });

  it('is true when all the pieces are on the board and large', () => {
    const rows = ['A.A.A.', '......', 'A.A.A.', '......', 'A.A...', '......'];
    expect(isPlayerWin(gameWithBoard(...rows), 'A')).toBe(true);
  });

  it('is false when the pieces on the board are all large but some are still in hand', () => {
    expect(isPlayerWin(gameWithBoard('A.A', '...', 'A.A'), 'A')).toBe(false);
  });

  it('is false for a player with no pieces on the board', () => {
    expect(isPlayerWin(gameWithBoard('...', '...', '...'), 'A')).toBe(false);
  });

  it('is false when all the pieces are on the board but not all large', () => {
    expect(isPlayerWin(ALL_ON_BOARD, 'A')).toBe(false);
  });
});

describe('doNextAction', () => {
  const run = (game: GameState, action: GameAction) => doNextAction(enqueueAction(game, action));

  const place = (char: 'a' | 'A' | 'b' | 'B', x: number, y: number): GameAction => ({
    type: 'placePiece',
    player: PIECES[char].owner,
    pieceType: PIECES[char].type,
    location: { x, y },
  });

  const boardOf = (...rows: string[]) => gameWithBoard(...rows).board;

  /** Like `gameWithBoard`, but each player also holds one piece of each type. */
  const gameWithHoldings = (...rows: string[]): GameState => ({
    ...gameWithBoard(...rows),
    playerHoldings: { A: { small: 1, large: 1 }, B: { small: 1, large: 1 } },
  });

  it('returns the game unchanged when the queue is empty', () => {
    const game = getInitialGameState();
    expect(doNextAction(game)).toBe(game);
  });

  it('runs only the first action in the queue', () => {
    const game = enqueueAction(getInitialGameState(), place('a', 0, 0));
    const result = doNextAction(enqueueAction(game, place('b', 2, 2)));
    expect(result.board).toEqual(boardOf('a.....', '......', '......', '......', '......', '......'));
    expect(result.actionQueue).toEqual([place('b', 2, 2)]);
  });

  it('throws for an unknown type of action', () => {
    const action = { type: 'unknown', player: 'A' } as unknown as GameAction;
    expect(() => run(getInitialGameState(), action)).toThrow('Unexpected value');
  });

  it.each<GameAction>([
    place('a', 1, 1),
    { type: 'graduateLine', player: 'A', pieces: coords([2, 0], [2, 1], [2, 2]) },
    { type: 'graduateSinglePiece', player: 'A', singlePiece: { x: 0, y: 0 } },
  ])("throws if it is not the player's turn to do a $type action", (action) => {
    // Valid for any of these actions, as long as it's player A's turn
    const rows = ['a.a.a.', '......', 'aaa.a.', '......', 'a.....', '......'];
    const game = gameWithHoldings(...rows);
    expect(() => run(game, action)).not.toThrow();
    expect(() => run({ ...game, completed: false, nextTurn: 'B' }, action)).toThrow(
      "by player A: it is player B's turn",
    );
  });

  it('throws if the game is over', () => {
    const game = completedGame(gameWithHoldings('...', '...', '...'));
    expect(() => run(game, place('a', 0, 0))).toThrow('the game is over');
  });

  describe('placePiece', () => {
    it('moves a piece from the holding to the board, and ends the turn', () => {
      const game = getInitialGameState();
      expect(run(game, place('a', 0, 1))).toEqual({
        ...game,
        board: boardOf('.a....', '......', '......', '......', '......', '......'),
        playerHoldings: { ...game.playerHoldings, A: { small: PIECE_COUNT - 1, large: 0 } },
        nextTurn: 'B',
      });
      expect(game).toEqual(getInitialGameState());
    });

    it('throws if the action is not valid', () => {
      const game = gameWithHoldings('b..', '...', '...');
      expect(() => run(game, place('a', 0, 0))).toThrow('the placement is not valid');
    });

    it('bumps pieces in all 8 directions', () => {
      const game = gameWithHoldings('.....', '.bbb.', '.b.b.', '.bbb.', '.....');
      expect(run(game, place('a', 2, 2)).board).toEqual(
        boardOf('b.b.b', '.....', 'b.a.b', '.....', 'b.b.b'),
      );
    });

    it("returns pieces bumped off the board to their owners' holdings", () => {
      const result = run(gameWithHoldings('b.a', '...', 'B..'), place('A', 1, 1));
      expect(result.board).toEqual(boardOf('...', '.A.', '...'));
      expect(result.playerHoldings).toEqual({
        A: { small: 2, large: 0 },
        B: { small: 2, large: 2 },
      });
    });

    it.each([
      { name: 'small does not bump large', char: 'a', before: '.B..', after: 'aB..' },
      { name: 'small bumps small', char: 'a', before: '.b..', after: 'a.b.' },
      { name: 'large bumps large', char: 'A', before: '.B..', after: 'A.B.' },
      { name: 'large bumps small', char: 'A', before: '.b..', after: 'A.b.' },
      { name: "a player's own pieces are bumped", char: 'a', before: '.a..', after: 'a.a.' },
      { name: 'a blocked piece does not move', char: 'A', before: '.bb.', after: 'Abb.' },
    ] as const)('$name', ({ char, before, after }) => {
      const game = gameWithHoldings(before, '....', '....', '....');
      expect(run(game, place(char, 0, 0)).board).toEqual(boardOf(after, '....', '....', '....'));
    });
  });

  describe('winning', () => {
    it.each([
      { winner: 'A', rows: ['.....', '.....', '.A...', '..A..', '..A..'] },
      { winner: 'B', rows: ['.....', '.....', '.B...', '..B..', '..B..'] },
    ])("completes the game when player A's move lines up $winner's pieces", ({ winner, rows }) => {
      const result = run(gameWithHoldings(...rows), place('A', 2, 0));
      expect(result).toMatchObject({ completed: true, winner, decision: null, actionQueue: [] });
      expect(result).not.toHaveProperty('nextTurn');
    });

    it('completes the game when the last piece is placed and all are large', () => {
      const rows = ['A.A.A.', '......', 'A.A.A.', '......', 'A.....', '......'];
      expect(run(gameWithHoldings(...rows), place('A', 4, 2))).toMatchObject({
        completed: true,
        winner: 'A',
        decision: null,
        actionQueue: [],
      });
    });

    it.each(['A', 'B'] as const)('is a tie if both players win on a move by %s', (char) => {
      const rows = ['.......', '.......', '..A.B..', '.A...B.', '.A...B.', '.......', '.......'];
      const game: GameState = { ...gameWithHoldings(...rows), completed: false, nextTurn: char };
      const result = run(game, place(char, 2, 3));
      expect(result).toMatchObject({ completed: true, winner: 'tie', decision: null });
      expect(result).not.toHaveProperty('nextTurn');
    });
  });

  describe('graduation', () => {
    /** Placing at (2, 0) bumps (2, 1) to complete the line (2, 2), (3, 2), (4, 2). */
    const ONE_LINE = gameWithHoldings('......', '......', '.a....', '..A...', '..a...', '......');
    /** The same, but the completed line is four long. */
    const TWO_LINES = gameWithHoldings('......', '......', '.a....', '..a...', '..a...', '..a...');
    const LINE = coords([2, 2], [3, 2], [4, 2]);
    const OTHER_LINE = coords([3, 2], [4, 2], [5, 2]);

    it('graduates the only possible line as the next action, before ending the turn', () => {
      const placed = run(ONE_LINE, place('a', 2, 0));
      expect(placed).toMatchObject({
        decision: null,
        nextTurn: 'A',
        actionQueue: [{ type: 'graduateLine', player: 'A', pieces: LINE }],
      });

      const graduated = doNextAction(placed);
      expect(graduated).toMatchObject({ decision: null, nextTurn: 'B', actionQueue: [] });
      expect(graduated.board).toEqual(
        boardOf('......', '......', 'a.....', '......', '......', '......'),
      );
      expect(graduated.playerHoldings.A).toEqual({ small: 0, large: 4 });
    });

    it('graduates before running actions that were already queued', () => {
      const next = place('b', 0, 5);
      const placed = doNextAction(enqueueAction(enqueueAction(ONE_LINE, place('a', 2, 0)), next));
      expect(placed.actionQueue.map(({ type }) => type)).toEqual(['graduateLine', 'placePiece']);
      expect(doNextAction(doNextAction(placed))).toMatchObject({ nextTurn: 'A', actionQueue: [] });
    });

    it('does not modify the original state', () => {
      const game = structuredClone(ONE_LINE);
      const placed = run(game, place('a', 2, 0));
      const placedCopy = structuredClone(placed);
      doNextAction(placed);
      expect(game).toEqual(ONE_LINE);
      expect(placed).toEqual(placedCopy);
    });

    it("does not graduate the other player's line", () => {
      const game = gameWithHoldings('.....', '.....', '.b...', '..b..', '..b..');
      expect(run(game, place('a', 2, 0))).toMatchObject({
        decision: null,
        nextTurn: 'B',
        actionQueue: [],
      });
    });

    it('asks the player to choose between several lines', () => {
      const deciding = run(TWO_LINES, place('a', 2, 0));
      expect(deciding).toMatchObject({
        nextTurn: 'A',
        actionQueue: [],
        decision: {
          type: 'chooseGraduationCandidate',
          candidates: [{ pieces: LINE }, { pieces: OTHER_LINE }],
        },
      });
      expect(() => run(deciding, place('a', 0, 0))).toThrow('the placement is not valid');

      const decided = run(deciding, { type: 'graduateLine', player: 'A', pieces: OTHER_LINE });
      expect(decided).toMatchObject({ decision: null, nextTurn: 'B' });
      expect(decided.board).toEqual(
        boardOf('......', '......', 'a.a...', '......', '......', '......'),
      );
    });

    it("does not let the other player act on a player's decision", () => {
      const game = run(TWO_LINES, place('a', 2, 0));
      game.board[0] = [PIECES.b, PIECES.b, PIECES.b, null, null, null];
      const pieces = coords([0, 0], [0, 1], [0, 2]);
      expect(() => run(game, { type: 'graduateLine', player: 'B', pieces })).toThrow(
        "by player B: it is player A's turn",
      );
    });

    describe('with all pieces on the board', () => {
      const deciding = run(
        gameWithHoldings('A.a.a.', '......', 'a.a.a.', '......', 'a.....', '......'),
        place('a', 4, 2),
      );

      it('asks the player to choose a single piece', () => {
        expect(deciding).toMatchObject({
          nextTurn: 'A',
          actionQueue: [],
          decision: { type: 'chooseGraduationCandidate', candidates: ['singlePiece'] },
        });
      });

      it.each([
        { type: 'large', singlePiece: { x: 0, y: 0 } },
        { type: 'small', singlePiece: { x: 0, y: 2 } },
      ])('returns a $type piece to the holding as large', ({ singlePiece }) => {
        const result = run(deciding, { type: 'graduateSinglePiece', player: 'A', singlePiece });
        expect(result).toMatchObject({ decision: null, nextTurn: 'B' });
        expect(result.board[singlePiece.x]?.[singlePiece.y]).toBeNull();
        expect(getAllPiecesOnBoardForPlayer(result, 'A')).toHaveLength(PIECE_COUNT - 1);
        expect(result.playerHoldings.A).toEqual({ small: 0, large: 2 });
      });

      it('offers both lines and single pieces if both are possible', () => {
        const game = gameWithHoldings('a...a.', '......', '.a..a.', '..a...', '..a.a.', '......');
        expect(run(game, place('a', 2, 0)).decision?.candidates).toEqual([
          { pieces: LINE },
          'singlePiece',
        ]);
      });
    });

    it('throws if the graduation is not valid', () => {
      const pieces = coords([2, 1], [3, 2], [4, 2]);
      expect(() => run(ONE_LINE, { type: 'graduateLine', player: 'A', pieces })).toThrow(
        'the line cannot be graduated',
      );
      expect(() =>
        run(ONE_LINE, { type: 'graduateSinglePiece', player: 'A', singlePiece: { x: 2, y: 1 } }),
      ).toThrow('the piece cannot be graduated');
    });
  });
});
