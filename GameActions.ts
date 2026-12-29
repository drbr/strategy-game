import { PIECE_COUNT, WINNING_ROW_SIZE } from './Defaults';
import {
  Coordinate,
  GameAction,
  GameState,
  Piece,
  Player,
  PieceInventory,
  PieceType,
} from './GameModel';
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
    decision: null,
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
export function validateAdjacentPieceLine(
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

function getAllPiecesOnBoardForPlayer(
  game: GameState,
  player: Player,
): { location: Coordinate; pieceType: PieceType }[] {
  // Find and return all pieces on the board for the given player
}

/** All 8 directions around a piece, for bumping */
const BUMP_DIRECTIONS: Coordinate[] = [
  ...LINE_DIRECTIONS,
  ...LINE_DIRECTIONS.map<Coordinate>(({ x, y }) => ({ x: -x, y: -y })),
];

function bump(game: GameState, placedPiece: { type: PieceType; location: Coordinate }) {
  // After placing a piece, every adjacent piece (in each of 8 BUMP_DIRECTIONS) gets bumped one square further
  // in that direction. Pieces can get bumped off the board, in which case they go back to the
  // player's inventory. If there is already a piece in the bump destination, the piece doesn't move.
  // A placed small piece will not bump large pieces, but every other piece size combination will get bumped.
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

export function isGraduateLineActionValid(
  game: GameState,
  action: GameAction & { type: 'graduateLine' },
): boolean {
  if (game.completed) return false;
  if (action.pieces.length !== WINNING_ROW_SIZE) return false;

  const validated = validateAdjacentPieceLine(game, action.pieces);
  if (!validated) return false;

  return validated.player === action.player && validated.small > 0;
}

export function isGraduateSinglePieceActionValid(
  game: GameState,
  action: GameAction & { type: 'graduateSinglePiece' },
): boolean {
  if (game.completed) return false;
  const allPieces = getAllPiecesOnBoardForPlayer(game, action.player);
  return allPieces.length === PIECE_COUNT;
}

export function isPlayerWin(game: GameState): boolean {
  // Return true if either:
  // - there exists a line of adjacent pieces for player of all large pieces
  // - all player's pieces (PIECE_COUNT of them) are on the board and they are all large
}

export function doNextAction(game: GameState): GameState {
  const [action, ...actionQueue] = game.actionQueue;
  if (!action) return game;

  const gameWithDequeued = { ...game, actionQueue };
  switch (action.type) {
    case 'placePiece':
      return placePiece(gameWithDequeued, action);
    case 'graduateLine':
      return graduateLine(gameWithDequeued, action);
    case 'graduateSinglePiece':
      return graduateSinglePiece(gameWithDequeued, action);
    default:
      return assertUnreachable(action);
  }
}

function placePiece(game: GameState, action: GameAction & { type: 'placePiece' }): GameState {
  // verify action is valid. If not, throw. Caller should have validated the action before making
  // it.
  // - Place a piece as indicated. Decrement the player's inventory accordingly.
  // - Then, call bump() to bump the pieces.
  // - After this, check for win conditions (adjacent row with all large pieces) and update the game
  //   state accordingly if either player has won.
  // - Finally, if no player has won, we'll check for graduation candidates: adjacent rows of pieces
  //   with not all large (can use the same list we found above), or if all pieces are on the board.
  //   If there are no candidates, do nothing, the turn is over. If there is exactly one choice,
  //   enqueue a "graduate" action with that set of pieces. If there is more than one, we'll need to
  //   put the game into a special state where we ask the player which one to choose, and then
  //   enqueue a "graduate" action with the chosen set. Use the "decision" state for this. It can be
  //   either a line, or, if all pieces are on the board, a single piece (large or small).
}

function graduateLine(game: GameState, action: GameAction & { type: 'graduateLine' }): GameState {
  // Verify action is valid; if not, throw. We'll assume that the game is not complete if we get here,
  // hence at least one of the pieces is small.
  // "Graduating" a line means to change all the small pieces into large, and remove them from the board.
  // So, remove the pieces from the line from the board, and increment the player's holding by that number of large pieces.
}

function graduateSinglePiece(
  game: GameState,
  action: GameAction & { type: 'graduateSinglePiece' },
): GameState {
  // First, verify the action is valid; if not, throw.
  //
  // Graduating a single piece can happen only when all the pieces are on the board. The player
  // may choose any one of them to return to their holding. If it's a large, it goes back as normal,
  // but if it's a small, it goes back to their holding as a large. Remove the given piece and return
  // it to the player's holding as a large.
}
