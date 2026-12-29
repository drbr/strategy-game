import { BOARD_SIZE, PIECE_COUNT, WINNING_ROW_SIZE } from '../Defaults';
import { Coordinate, GameAction, GameState, PieceType, Player } from '../GameModel';

/**
 * The same rules as GameActions, in a form that's fast enough to play thousands of games per second.
 * GameActions is the reference: FastGame.test.ts checks that they agree by playing random games.
 *
 * Everything is a number:
 * - A square is an index into the board, column by column.
 * - A player is 0 (A) or 1 (B).
 * - A piece is 1 + 2 * player, plus 1 if it's large. An empty square is 0.
 * - An action is an index into this list: placing a small piece on each square, placing a large piece
 *   on each square, graduating each line, graduating the single piece on each square.
 */

export const ONGOING = -1;
export const TIE = 2;
/** ONGOING, TIE, or the player who won */
export type Outcome = number;

const SQUARE_COUNT = BOARD_SIZE ** 2;
const OFF_BOARD = -1;

function getSquare(x: number, y: number): number {
  const isOnBoard = x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;
  return isOnBoard ? x * BOARD_SIZE + y : OFF_BOARD;
}

function getCoordinate(square: number): Coordinate {
  return { x: Math.floor(square / BOARD_SIZE), y: square % BOARD_SIZE };
}

const SQUARES = Array.from({ length: SQUARE_COUNT }, (_, square) => square);

const LINE_DIRECTIONS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;
const BUMP_DIRECTIONS = [...LINE_DIRECTIONS, ...LINE_DIRECTIONS.map(([dx, dy]) => [-dx, -dy] as const)];

/** Every line that could be graduated, in the same order that GameActions finds them */
const LINES: number[][] = SQUARES.flatMap((square) => {
  const { x, y } = getCoordinate(square);
  return LINE_DIRECTIONS.map(([dx, dy]) =>
    Array.from({ length: WINNING_ROW_SIZE }, (_, i) => getSquare(x + i * dx, y + i * dy)),
  ).filter((line) => !line.includes(OFF_BOARD));
});

/** For each square, the [from, to] of everything that could get bumped by placing a piece there */
const BUMPS: [from: number, to: number][][] = SQUARES.map((square) => {
  const { x, y } = getCoordinate(square);
  return BUMP_DIRECTIONS.map(([dx, dy]): [number, number] => [
    getSquare(x + dx, y + dy),
    getSquare(x + 2 * dx, y + 2 * dy),
  ]).filter(([from]) => from !== OFF_BOARD);
});

const FIRST_LINE_ACTION = 2 * SQUARE_COUNT;
const FIRST_SINGLE_ACTION = FIRST_LINE_ACTION + LINES.length;
export const ACTION_COUNT = FIRST_SINGLE_ACTION + SQUARE_COUNT;

const PLAYERS: Player[] = ['A', 'B'];
const PIECE_TYPES: PieceType[] = ['small', 'large'];

const isLarge = (piece: number) => piece !== 0 && (piece & 1) === 0;
const getOwner = (piece: number) => (piece - 1) >> 1;

/** A game that changes in place. Only valid actions may be played: it doesn't check them. */
export class FastGame {
  readonly board = new Uint8Array(SQUARE_COUNT);
  /** How many of each piece are in the players' holdings, by piece number. Index 0 isn't used. */
  readonly held = new Uint8Array(5);
  /** How many of each piece are on the board, by piece number. Index 0 isn't used. */
  readonly placed = new Uint8Array(5);
  /** The player who acts next */
  turn = 0;
  /** Whether they have to choose what to graduate, instead of placing a piece */
  isChoosing = false;
  outcome: Outcome = ONGOING;

  /** The state must not have any actions in its queue. */
  static from(game: GameState): FastGame {
    if (game.boardSize !== BOARD_SIZE) throw new Error('The board is not the default size');
    if (game.actionQueue.length > 0) throw new Error('There are unfinished actions');

    const result = new FastGame();
    PLAYERS.forEach((player, playerIndex) => {
      PIECE_TYPES.forEach((type, typeIndex) => {
        const piece = 1 + 2 * playerIndex + typeIndex;
        result.held[piece] = game.playerHoldings[player][type];
        SQUARES.forEach((square) => {
          const { x, y } = getCoordinate(square);
          const current = game.board[x]?.[y];
          if (current?.owner !== player || current.type !== type) return;
          result.board[square] = piece;
          result.placed[piece]!++;
        });
      });
    });
    if (game.completed) {
      result.outcome = game.winner === 'tie' ? TIE : PLAYERS.indexOf(game.winner);
    } else {
      result.turn = PLAYERS.indexOf(game.nextTurn);
      result.isChoosing = game.decision !== null;
    }
    return result;
  }

  copyFrom(other: FastGame): void {
    this.board.set(other.board);
    for (let piece = 1; piece <= 4; piece++) {
      this.held[piece] = other.held[piece]!;
      this.placed[piece] = other.placed[piece]!;
    }
    this.turn = other.turn;
    this.isChoosing = other.isChoosing;
    this.outcome = other.outcome;
  }

  getActions(): number[] {
    const actions: number[] = [];
    if (this.outcome !== ONGOING) return actions;
    const small = 1 + 2 * this.turn;

    if (this.isChoosing) {
      for (let line = 0; line < LINES.length; line++) {
        if (this.ownsLine(line, this.turn)) actions.push(FIRST_LINE_ACTION + line);
      }
      if (this.countPlaced(this.turn) === PIECE_COUNT) {
        for (let square = 0; square < SQUARE_COUNT; square++) {
          const piece = this.board[square]!;
          if (piece !== 0 && getOwner(piece) === this.turn) {
            actions.push(FIRST_SINGLE_ACTION + square);
          }
        }
      }
      return actions;
    }

    for (let type = 0; type < 2; type++) {
      if (this.held[small + type] === 0) continue;
      for (let square = 0; square < SQUARE_COUNT; square++) {
        if (this.board[square] === 0) actions.push(type * SQUARE_COUNT + square);
      }
    }
    return actions;
  }

  /** The same as choosing evenly from `getActions`, but faster. `random` is like `Math.random`. */
  getRandomAction(random: () => number): number {
    if (this.isChoosing) {
      const actions = this.getActions();
      return actions[Math.floor(random() * actions.length)]!;
    }
    const small = 1 + 2 * this.turn;
    const hasSmall = this.held[small]! > 0;
    const hasLarge = this.held[small + 1]! > 0;
    const type = hasSmall && hasLarge ? (random() < 0.5 ? 0 : 1) : hasLarge ? 1 : 0;
    // Most of the board is always empty, so this doesn't take many tries
    let square;
    do square = Math.floor(random() * SQUARE_COUNT);
    while (this.board[square] !== 0);
    return type * SQUARE_COUNT + square;
  }

  play(action: number): void {
    if (action < FIRST_LINE_ACTION) {
      const type = action < SQUARE_COUNT ? 0 : 1;
      this.place(type, action - type * SQUARE_COUNT);
    } else if (action < FIRST_SINGLE_ACTION) {
      this.graduateLine(action - FIRST_LINE_ACTION);
    } else {
      this.graduate(action - FIRST_SINGLE_ACTION);
      this.endTurn();
    }
  }

  private place(type: number, square: number): void {
    const { board, held, placed } = this;
    const placedPiece = 1 + 2 * this.turn + type;
    board[square] = placedPiece;
    held[placedPiece]!--;
    placed[placedPiece]!++;

    const bumps = BUMPS[square]!;
    for (let i = 0; i < bumps.length; i++) {
      const bump = bumps[i]!;
      const from = bump[0];
      const to = bump[1];
      const piece = board[from]!;
      if (piece === 0 || (type === 0 && isLarge(piece))) continue;
      if (to === OFF_BOARD) {
        held[piece]!++;
        placed[piece]!--;
      } else if (board[to] === 0) {
        board[to] = piece;
      } else {
        continue;
      }
      board[from] = 0;
    }

    const player = this.turn;
    const hasWon = this.isWinner(player);
    const hasLost = this.isWinner(1 - player);
    if (hasWon || hasLost) {
      this.outcome = hasWon && hasLost ? TIE : hasWon ? player : 1 - player;
      return;
    }

    const count = this.countPlaced(player);
    let lineCount = 0;
    let foundLine = 0;
    if (count >= WINNING_ROW_SIZE) {
      for (let line = 0; line < LINES.length; line++) {
        if (!this.ownsLine(line, player)) continue;
        lineCount++;
        foundLine = line;
      }
    }
    if (count === PIECE_COUNT || lineCount > 1) this.isChoosing = true;
    else if (lineCount === 1) this.graduateLine(foundLine);
    else this.endTurn();
  }

  private graduateLine(line: number): void {
    const squares = LINES[line]!;
    for (let i = 0; i < squares.length; i++) this.graduate(squares[i]!);
    this.endTurn();
  }

  private graduate(square: number): void {
    this.placed[this.board[square]!]!--;
    this.held[2 + 2 * this.turn]!++;
    this.board[square] = 0;
  }

  private endTurn(): void {
    this.isChoosing = false;
    this.turn = 1 - this.turn;
  }

  private countPlaced(player: number): number {
    return this.placed[1 + 2 * player]! + this.placed[2 + 2 * player]!;
  }

  private ownsLine(line: number, player: number): boolean {
    const squares = LINES[line]!;
    for (let i = 0; i < squares.length; i++) {
      const piece = this.board[squares[i]!]!;
      if (piece === 0 || getOwner(piece) !== player) return false;
    }
    return true;
  }

  private isWinner(player: number): boolean {
    const large = 2 + 2 * player;
    const count = this.placed[large]!;
    if (count === PIECE_COUNT) return true;
    if (count < WINNING_ROW_SIZE) return false;
    for (let line = 0; line < LINES.length; line++) {
      const squares = LINES[line]!;
      let i = 0;
      while (i < squares.length && this.board[squares[i]!] === large) i++;
      if (i === squares.length) return true;
    }
    return false;
  }
}

/** Converts an action to the kind that GameActions uses. */
export function toGameAction(action: number, turn: number): GameAction {
  const player = PLAYERS[turn]!;
  if (action < FIRST_LINE_ACTION) {
    const pieceType = action < SQUARE_COUNT ? 'small' : 'large';
    const location = getCoordinate(action % SQUARE_COUNT);
    return { type: 'placePiece', player, pieceType, location };
  }
  if (action < FIRST_SINGLE_ACTION) {
    const pieces = LINES[action - FIRST_LINE_ACTION]!.map(getCoordinate);
    return { type: 'graduateLine', player, pieces };
  }
  const singlePiece = getCoordinate(action - FIRST_SINGLE_ACTION);
  return { type: 'graduateSinglePiece', player, singlePiece };
}
