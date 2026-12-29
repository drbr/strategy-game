import { WINNING_ROW_SIZE } from './Defaults';
import { Coordinate, GameAction, GameState, Piece, Player, PieceInventory } from './GameModel';
import { assertUnreachable } from './utils';

export function getInitialGameState(boardSize: number, pieceCount: number): GameState {
  const blankBoard: (Piece | null)[][] = Array.from({ length: boardSize }, () =>
    new Array(boardSize).fill(null),
  );
  return {
    boardSize: boardSize,
    completed: false,
    nextTurn: 'A',
    actionQueue: [],
    board: blankBoard,
    playerHoldings: {
      A: { small: pieceCount, large: 0 },
      B: { small: pieceCount, large: 0 },
    },
  };
}

export function enqueueAction(game: GameState, action: GameAction): GameState {
  return { ...game, actionQueue: [...game.actionQueue, action] };
}

function isLocationOnBoard(game: GameState, location: Coordinate): boolean {
  const { x, y } = location;
  return x >= 0 && x < game.boardSize && y >= 0 && y < game.boardSize;
}

function getPieceAtLocation(game: GameState, location: Coordinate): Piece | null {
  if (!isLocationOnBoard(game, location)) return null;
  const { x, y } = location;
  return game.board[x]?.[y] ?? null;
}

/**
 * The four directions that a "line" could extend from a piece, not duplicated in the
 * reverse direction
 */
const LINE_DIRECTIONS: Coordinate[] = [
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: 1, y: 1 },
  { x: 1, y: -1 },
];

/** All 8 directions around a piece, for bumping */
const BUMP_DIRECTIONS: Coordinate[] = [
  ...LINE_DIRECTIONS,
  ...LINE_DIRECTIONS.map<Coordinate>(({ x, y }) => ({ x: -x, y: -y })),
];

/**
 * Returns all the rows/colums/diagonals of length WINNING_ROW_SIZE of pieces
 * owned by the given player.
 */
export function getAdacentPieceLinesOnBoard(game: GameState, player: Player): Coordinate[][] {
  const size = WINNING_ROW_SIZE;
  if (size < 2 || size > game.boardSize) return [];

  const results: Coordinate[][] = [];

  for (let x = 0; x < game.boardSize; x++) {
    for (let y = 0; y < game.boardSize; y++) {
      for (const { x: dx, y: dy } of LINE_DIRECTIONS) {
        const line: Coordinate[] = [];
        for (let i = 0; i < size; i++) {
          const location: Coordinate = { x: x + i * dx, y: y + i * dy };
          const piece = getPieceAtLocation(game, location);
          if (piece?.owner !== player) break;
          line.push(location);
        }
        if (line.length === size) results.push(line);
      }
    }
  }
  return results;
}

/**
 * Verifies that a set of locations is an unbroken row/column/diagonal of adjacent pieces all owned
 * by the same player. The pieces may be given in any order.
 *
 * Returns the owner and the number of pieces of each type, or `false` if the set is not valid.
 */
export function validateAdjacentPieces(
  game: GameState,
  coords: Coordinate[],
): ({ player: Player } & PieceInventory) | false {
  const [firstLocation] = coords;
  if (!firstLocation) return false;

  const firstPiece = getPieceAtLocation(game, firstLocation);
  if (!firstPiece) return false;

  const counts: PieceInventory = { small: 0, large: 0 };

  for (const location of coords) {
    const boardPiece = getPieceAtLocation(game, location);
    if (boardPiece?.owner !== firstPiece.owner) return false;
    counts[boardPiece.type]++;
  }

  // Sorting by x, then y, means that the step between neighbors is always one of LINE_DIRECTIONS
  const locations = [...coords].sort((a, b) => a.x - b.x || a.y - b.y);
  const isLine = LINE_DIRECTIONS.some(({ x: dx, y: dy }) =>
    locations.every(({ x, y }, i) => {
      const previous = locations[i - 1];
      return !previous || (x === previous.x + dx && y === previous.y + dy);
    }),
  );
  if (!isLine) return false;

  return { player: firstPiece.owner, ...counts };
}

export function isPlacePieceActionValid(
  game: GameState,
  action: GameAction & { type: 'placePiece' },
): boolean {
  const { player, piece, location } = action;

  if (game.completed) return false;
  if (game.playerHoldings[player][piece.type] < 1) return false;
  if (!isLocationOnBoard(game, location)) return false;
  if (getPieceAtLocation(game, location) !== null) return false;

  return true;
}

export function isGraduateActionValid(
  game: GameState,
  action: GameAction & { type: 'graduate' },
): boolean {
  if (game.completed) return false;
  if (action.pieces.length !== WINNING_ROW_SIZE) return false;

  const validated = validateAdjacentPieces(game, action.pieces);
  if (!validated) return false;

  return validated.player === action.player && validated.small > 0;
}

export function doNextAction(game: GameState): GameState {
  const [action, ...actionQueue] = game.actionQueue;
  if (!action) return game;

  const gameWithDequeued = { ...game, actionQueue };
  switch (action.type) {
    case 'placePiece':
      return placePiece(gameWithDequeued, action);
    case 'graduate':
      return graduate(gameWithDequeued, action);
    default:
      return assertUnreachable(action);
  }
}

function placePiece(game: GameState, action: GameAction & { type: 'placePiece' }): GameState {
  throw new Error('placePiece is not implemented');
}

function graduate(game: GameState, action: GameAction & { type: 'graduate' }): GameState {
  throw new Error('graduate is not implemented');
}

/*
Order of a move:
- Verify move is valid (game cannot be complete)
- Place piece
- Do bumps
- Check for win (action player)
- Check for win (other player)
- Check for graduations, allow player to choose if needed
*/
