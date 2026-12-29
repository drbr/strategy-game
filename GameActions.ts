import { BOARD_SIZE, PIECE_COUNT, WINNING_ROW_SIZE } from './Defaults';
import {
  Coordinate,
  DecisionState,
  GameAction,
  GameState,
  Piece,
  Player,
  PieceInventory,
  PieceType,
  PlacePieceAction,
} from './GameModel';
import { assertUnreachable } from './utils';

export function getInitialGameState(): GameState {
  const blankBoard: (Piece | null)[][] = Array.from({ length: BOARD_SIZE }, () =>
    new Array(BOARD_SIZE).fill(null),
  );
  return {
    boardSize: BOARD_SIZE,
    completed: false,
    nextTurn: 'A',
    actionQueue: [],
    board: blankBoard,
    decision: null,
    playerHoldings: {
      A: { small: PIECE_COUNT, large: 0 },
      B: { small: PIECE_COUNT, large: 0 },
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

/** Returns a copy of the game with the given space set to `piece`, or emptied if it is null. */
function setPieceAtLocation(game: GameState, location: Coordinate, piece: Piece | null): GameState {
  const board = game.board.map((column, x) =>
    x === location.x ? column.map((current, y) => (y === location.y ? piece : current)) : column,
  );
  return { ...game, board };
}

/** Returns a copy of the game with `change` added to the player's holding of the given type. */
function adjustHolding(
  game: GameState,
  player: Player,
  pieceType: PieceType,
  change: number,
): GameState {
  const holding = game.playerHoldings[player];
  return {
    ...game,
    playerHoldings: {
      ...game.playerHoldings,
      [player]: { ...holding, [pieceType]: holding[pieceType] + change },
    },
  };
}

function getOtherPlayer(player: Player): Player {
  return player === 'A' ? 'B' : 'A';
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

/** Returns all the pieces on the board owned by the given player. */
export function getAllPiecesOnBoardForPlayer(
  game: GameState,
  player: Player,
): { location: Coordinate; pieceType: PieceType }[] {
  return game.board.flatMap((column, x) =>
    column.flatMap((piece, y) =>
      piece?.owner === player ? [{ location: { x, y }, pieceType: piece.type }] : [],
    ),
  );
}

/** All 8 directions around a piece, for bumping */
const BUMP_DIRECTIONS: Coordinate[] = [
  ...LINE_DIRECTIONS,
  ...LINE_DIRECTIONS.map<Coordinate>(({ x, y }) => ({ x: -x, y: -y })),
];

/** The movement of a single bumped piece. `to` is null if it gets bumped off the board. */
export type Bump = { piece: Piece; from: Coordinate; to: Coordinate | null };

/**
 * Returns the bumps that placing a piece would cause, whether or not it has been placed yet.
 *
 * After placing a piece, every adjacent piece (in each of 8 BUMP_DIRECTIONS) gets bumped one square
 * further in that direction. Pieces can get bumped off the board, in which case they go back to
 * their owner's inventory. If there is already a piece in the bump destination, the piece doesn't
 * move. A placed small piece will not bump large pieces, but every other piece size combination will
 * get bumped.
 *
 * The bumps are independent of each other: every destination is two squares from the placed piece,
 * so no bump can fill or empty a square that another one depends on.
 */
export function getBumps(game: GameState, { pieceType, location }: PlacePieceAction): Bump[] {
  const { x, y } = location;
  return BUMP_DIRECTIONS.flatMap(({ x: dx, y: dy }) => {
    const from: Coordinate = { x: x + dx, y: y + dy };
    const to: Coordinate = { x: x + 2 * dx, y: y + 2 * dy };

    const piece = getPieceAtLocation(game, from);
    if (!piece) return [];
    if (pieceType === 'small' && piece.type === 'large') return [];
    if (getPieceAtLocation(game, to)) return [];

    return [{ piece, from, to: isLocationOnBoard(game, to) ? to : null }];
  });
}

function applyBump(game: GameState, { piece, from, to }: Bump): GameState {
  const removed = setPieceAtLocation(game, from, null);
  return to
    ? setPieceAtLocation(removed, to, piece)
    : adjustHolding(removed, piece.owner, piece.type, 1);
}

export function isPlacePieceActionValid(
  game: GameState,
  action: GameAction & { type: 'placePiece' },
): boolean {
  const { player, pieceType, location } = action;

  if (game.completed) return false;
  if (game.decision) return false;
  if (game.playerHoldings[player][pieceType] < 1) return false;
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
  if (getPieceAtLocation(game, action.singlePiece)?.owner !== action.player) return false;

  const allPieces = getAllPiecesOnBoardForPlayer(game, action.player);
  return allPieces.length === PIECE_COUNT;
}

/**
 * Returns true if either:
 * - there exists a line of adjacent pieces for the player of all large pieces
 * - all the player's pieces (PIECE_COUNT of them) are on the board and they are all large
 */
export function isPlayerWin(game: GameState, player: Player): boolean {
  const hasLargeLine = getAdacentPieceLinesOnBoard(game, player).some((line) =>
    line.every((location) => getPieceAtLocation(game, location)?.type === 'large'),
  );
  if (hasLargeLine) return true;

  const allPieces = getAllPiecesOnBoardForPlayer(game, player);
  return (
    allPieces.length === PIECE_COUNT && allPieces.every(({ pieceType }) => pieceType === 'large')
  );
}

/**
 * Returns the player's valid choices for graduation. `'singlePiece'` means that the player may
 * graduate any one of their pieces on the board (see `getAllPiecesOnBoardForPlayer`).
 */
function getGraduationCandidates(game: GameState, player: Player): DecisionState['candidates'] {
  const candidates: DecisionState['candidates'] = getAdacentPieceLinesOnBoard(game, player)
    .filter((pieces) => isGraduateLineActionValid(game, { type: 'graduateLine', player, pieces }))
    .map((pieces) => ({ pieces }));

  if (getAllPiecesOnBoardForPlayer(game, player).length === PIECE_COUNT) {
    candidates.push('singlePiece');
  }
  return candidates;
}

function rejectionError(action: GameAction, reason: string): Error {
  return new Error(`Rejected ${action.type} action by player ${action.player}: ${reason}`);
}

/**
 * Runs the first action in the queue, if there is one. Throws if the game is over, if it isn't the
 * acting player's turn, or if the action is not valid. The caller is expected to prevent all of
 * these, so there is no recovery: the action is still in the queue of the state that was passed in.
 */
export function doNextAction(game: GameState): GameState {
  const [action, ...actionQueue] = game.actionQueue;
  if (!action) return game;
  if (game.completed) throw rejectionError(action, 'the game is over');
  if (action.player !== game.nextTurn) {
    throw rejectionError(action, `it is player ${game.nextTurn}'s turn`);
  }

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

function completeGame(game: GameState, winner: Player | 'tie'): GameState {
  const { boardSize, board, playerHoldings, actionQueue } = game;
  return {
    boardSize,
    board,
    playerHoldings,
    actionQueue,
    decision: null,
    completed: true,
    winner,
  };
}

/** Clears any pending decision, and passes the turn to the other player. */
function endTurn(game: GameState, player: Player): GameState {
  return { ...game, completed: false, decision: null, nextTurn: getOtherPlayer(player) };
}

/**
 * Places a piece from the player's holding, bumps the pieces around it, and then checks for wins and
 * graduations. Throws if the action is not valid; the caller should have validated it already.
 *
 * It remains the player's turn until any graduation is done. If there is only one possible
 * graduation, it becomes the next action in the queue. If there are several, the game goes into the
 * "decision" state, and the caller must enqueue a graduate action with the player's choice.
 */
function placePiece(game: GameState, action: GameAction & { type: 'placePiece' }): GameState {
  if (!isPlacePieceActionValid(game, action)) {
    throw rejectionError(action, 'the placement is not valid');
  }
  const { player, pieceType, location } = action;

  let result = setPieceAtLocation(game, location, { type: pieceType, owner: player });
  result = adjustHolding(result, player, pieceType, -1);
  result = getBumps(result, action).reduce(applyBump, result);

  // Bumping can complete a line for either player, or for both at once, which is a tie
  const otherPlayer = getOtherPlayer(player);
  const playerWins = isPlayerWin(result, player);
  const otherPlayerWins = isPlayerWin(result, otherPlayer);
  if (playerWins && otherPlayerWins) return completeGame(result, 'tie');
  if (playerWins) return completeGame(result, player);
  if (otherPlayerWins) return completeGame(result, otherPlayer);

  const candidates = getGraduationCandidates(result, player);
  const [firstCandidate] = candidates;
  if (!firstCandidate) return endTurn(result, player);

  // 'singlePiece' is always a choice, because it allows any of the player's pieces
  if (candidates.length === 1 && firstCandidate !== 'singlePiece') {
    const graduateAction: GameAction = { type: 'graduateLine', player, ...firstCandidate };
    // This goes ahead of anything already queued, since it's part of the current turn
    return { ...result, actionQueue: [graduateAction, ...result.actionQueue] };
  }

  return { ...result, decision: { type: 'chooseGraduationCandidate', candidates } };
}

/**
 * Removes a piece from the board and returns it to its owner's holding as a large piece, whichever
 * type it was before.
 */
function graduatePiece(game: GameState, player: Player, location: Coordinate): GameState {
  return adjustHolding(setPieceAtLocation(game, location, null), player, 'large', 1);
}

/**
 * Graduates every piece in a line, and ends the turn. Throws if the action is not valid.
 */
function graduateLine(game: GameState, action: GameAction & { type: 'graduateLine' }): GameState {
  if (!isGraduateLineActionValid(game, action)) {
    throw rejectionError(action, 'the line cannot be graduated');
  }
  const { player, pieces } = action;

  const graduated = pieces.reduce(
    (result, location) => graduatePiece(result, player, location),
    game,
  );
  return endTurn(graduated, player);
}

/**
 * Graduates any one of the player's pieces, and ends the turn. This can happen only when all of the
 * player's pieces are on the board. Throws if the action is not valid.
 */
function graduateSinglePiece(
  game: GameState,
  action: GameAction & { type: 'graduateSinglePiece' },
): GameState {
  if (!isGraduateSinglePieceActionValid(game, action)) {
    throw rejectionError(action, 'the piece cannot be graduated');
  }
  return endTurn(graduatePiece(game, action.player, action.singlePiece), action.player);
}
