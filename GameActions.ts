import { AdjacentPieceSet, Coordinate, GameAction, GameState, Piece, Player } from './GameModel';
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
  const [x, y] = location;
  return x >= 0 && x < game.boardSize && y >= 0 && y < game.boardSize;
}

function isLocationOccupied(game: GameState, location: Coordinate): boolean {
  const [x, y] = location;
  const pieceAtLocation = game.board[x][y];
  return pieceAtLocation !== null;
}

/**
 * The four directions that a "line" could extend from a piece, not duplicated in the
 * reverse direction
 */
const LINE_DIRECTIONS: Coordinate[] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

/** All 8 directions around a piece, for bumping */
const BUMP_DIRECTIONS: Coordinate[] = [
  ...LINE_DIRECTIONS,
  ...LINE_DIRECTIONS.map<Coordinate>(([x, y]) => [-x, -y]),
];

/**
 * Returns all the rows/colums/diagonals of size `size` of pieces owned by `player`.
 */
export function getAdjacentPieces(game: GameState, player: Player, size: number): AdjacentPieceSet[] {
  if (size < 2 || size > game.boardSize) return [];

  const results: AdjacentPieceSet[] = [];

  for (let x = 0; x < game.boardSize; x++) {
    for (let y = 0; y < game.boardSize; y++) {
      for (const [dx, dy] of LINE_DIRECTIONS) {
        const line: AdjacentPieceSet = [];
        for (let i = 0; i < size; i++) {
          const location: Coordinate = [x + i * dx, y + i * dy];
          if (!isLocationOnBoard(game, location)) break;
          const piece = game.board[location[0]][location[1]];
          if (piece?.owner !== player) break;
          line.push({ location, piece });
        }
        if (line.length === size) results.push(line);
      }
    }
  }
  return results;
}

function validateAdjacentPieces(game: GameState, apSet: AdjacentPieceSet): { player: Player, [P in PieceType]: number } | false {
  // make sure the adjacent piece set is actually adjacent, all owned by the same player
  // If so, return the number of pieces of each type in it and the player who owns it
  // If not, return false
}

export function isPlacePieceActionValid(
  game: GameState,
  action: GameAction & { type: 'placePiece' },
): boolean {
  const { player, piece, location } = action;

  if (game.completed) return false;
  if (game.playerHoldings[player][piece.type] < 1) return false;
  if (!isLocationOnBoard(game, location)) return false;
  if (isLocationOccupied(game, location)) return false;

  return true;
}

export function isGraduateActionValid(
  game: GameState,
  action: GameAction & { type: 'graduate' },
): boolean {
  const
  // is adjacent piece set actually adjacent and owned by same player
  // is there at least one small piece
}

export function doAction(game: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'placePiece':
      return placePiece(game, action);
    case 'graduate':
      return game;
    default:
      assertUnreachable(action);
  }
}

function placePiece(game: GameState, action: GameAction & { type: 'placePiece' }): GameState;

/*
Order of a move:
- Verify move is valid (game cannot be complete)
- Place piece
- Do bumps
- Check for win (action player)
- Check for win (other player)
- Check for graduations, allow player to choose if needed
*/
