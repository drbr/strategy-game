import { PIECE_COUNT } from '../Defaults';
import { doNextAction, enqueueAction, getInitialGameState } from '../GameActions';
import { GameState, Piece, PieceType, Player } from '../GameModel';

const PIECES: Record<string, Piece | null> = {
  '.': null,
  a: { type: 'small', owner: 'A' },
  A: { type: 'large', owner: 'A' },
  b: { type: 'small', owner: 'B' },
  B: { type: 'large', owner: 'B' },
};

/**
 * Makes a game state from a drawing of the board, laid out as it appears on screen: each string is a
 * row, from top to bottom. Lowercase is a small piece, uppercase is large, "." is empty.
 *
 * Whatever isn't on the board is in the players' holdings, all small except for `largeInHand`.
 */
export function drawGame(
  rows: string[],
  { nextTurn = 'A', largeInHand = {} }: DrawGameOptions = {},
): GameState {
  const board = rows.map((_, x) =>
    rows.map((row) => {
      const piece = PIECES[row[x] ?? ''];
      if (piece === undefined) throw new Error(`Unknown piece in row "${row}"`);
      return piece;
    }),
  );

  const getHolding = (player: Player) => {
    const onBoard = board.flat().filter((piece) => piece?.owner === player).length;
    const large = largeInHand[player] ?? 0;
    const small = PIECE_COUNT - onBoard - large;
    if (small < 0) throw new Error(`Player ${player} has more than ${PIECE_COUNT} pieces`);
    return { small, large };
  };

  return {
    boardSize: rows.length,
    board,
    playerHoldings: { A: getHolding('A'), B: getHolding('B') },
    actionQueue: [],
    decision: null,
    completed: false,
    nextTurn,
  };
}

type DrawGameOptions = { nextTurn?: Player; largeInHand?: { [P in Player]?: number } };

/** Places a piece for the player whose turn it is, to get to the state that results. */
function afterPlacing(game: GameState, pieceType: PieceType, x: number, y: number): GameState {
  if (game.completed) throw new Error('The game is already over');
  const player = game.nextTurn;
  return doNextAction(
    enqueueAction(game, { type: 'placePiece', player, pieceType, location: { x, y } }),
  );
}

export type Scenario = { name: string; createGame: () => GameState };

/** Game states to start from. The keys are used in the URL, as in `?scenario=bumps`. */
export const SCENARIOS: Record<string, Scenario> = {
  new: { name: 'New game', createGame: getInitialGameState },
  bumps: {
    name: 'Lots to bump',
    createGame: () =>
      drawGame(['.b.a..', 'bB....', '...b.a', '.a.Ab.', '....b.', '..a..b'], {
        largeInHand: { A: 2, B: 1 },
      }),
  },
  // Placing a piece in the gap makes four in a row, because the pieces around it are all blocked
  'four-in-a-row': {
    name: 'Make four in a row',
    createGame: () => drawGame(['.....b', '......', 'aa.ab.', '......', '.b....', '......']),
  },
  'choose-line': {
    name: 'Choose between crossing lines',
    createGame: () =>
      afterPlacing(drawGame(['......', '..a..b', '...aA.', '.ba...', '..a...', '.....b']), 'small', 2, 0),
  },
  'choose-any': {
    name: 'Choose a line or any piece',
    createGame: () =>
      afterPlacing(drawGame(['a.....', '..a..b', '...aa.', '.b....', '.....a', 'A.a..b']), 'small', 2, 0),
  },
  'computer-chooses': {
    name: 'Computer chooses a line',
    createGame: () =>
      afterPlacing(
        drawGame(['......', '..b..a', '...bb.', '.ab...', '..b...', '.....a'], { nextTurn: 'B' }),
        'small',
        2,
        0,
      ),
  },
  'computer-graduates-one': {
    name: 'Computer graduates one piece',
    createGame: () =>
      afterPlacing(
        drawGame(['b...b.', '.....a', 'b.b.b.', '......', 'b..B..', '.a...a'], { nextTurn: 'B' }),
        'small',
        2,
        0,
      ),
  },
  win: {
    name: 'Win in one move',
    createGame: () =>
      drawGame(['......', '..A...', '...AA.', '.b....', '....b.', 'b.....'], {
        largeInHand: { A: 1 },
      }),
  },
  tie: {
    name: 'Tie in one move',
    createGame: () =>
      drawGame(['......', '......', '.A.B..', 'A...B.', 'A...B.', '......'], {
        largeInHand: { A: 1 },
      }),
  },
};
