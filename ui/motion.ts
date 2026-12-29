import { Coordinate, PieceType, Player } from '../GameModel';

/**
 * How long the hard Monte Carlo opponent searches for its move. More time makes it stronger. It moves as
 * soon as it's done, which can be earlier if there's nothing left to figure out.
 */
export const HARD_SEARCH_MS = 1400;
/**
 * How many simulations the easy Monte Carlo opponent does for each move. More makes it stronger. The
 * hard one does about 30,000 on a fast computer.
 */
export const EASY_SIMULATIONS = 200;
/** How long the random and easy opponents pretend to think, since they choose almost instantly */
export const COMPUTER_THINKING_MS = 1500;
/** How long the computer holds a piece over its square before dropping it */
export const COMPUTER_HOLD_MS = 500;
/** How long to wait after a piece is placed, before the pieces around it get bumped */
export const BUMP_DELAY_MS = 0;
/** How long a bumped piece takes to move one square */
export const BUMP_MS = 450;
/** How long a piece waits after it's bumped off the board, before it shrinks */
export const SHRINK_DELAY_MS = 100;
/** How long a piece takes to shrink to a dot */
export const SHRINK_MS = 200;
/** When the dot starts to travel back to its holding, after it's bumped off the board */
export const ARC_DELAY_MS = SHRINK_DELAY_MS + SHRINK_MS + 100;
/** How long the board takes to fade its focus to the graduating pieces, before they change */
export const FOCUS_MS = 300;
/** Squares changing color while the human chooses what to graduate, both for hovering and choosing */
export const HIGHLIGHT_MS = 150;
/** How long a piece is shown graduating on its square, before it moves */
export const CELEBRATE_MS = 800;
/** When a graduating piece starts to travel back to its holding */
export const GRADUATE_DELAY_MS = FOCUS_MS + CELEBRATE_MS;

/** How fast the computer moves a piece from its holding to the board */
const PLAY_SQUARES_PER_SECOND = 4;
/** How fast graduated pieces go back to their holding */
const GRADUATE_SQUARES_PER_SECOND = 14;
/** How fast pieces that were bumped off the board go back to their holding */
const ARC_SQUARES_PER_SECOND = 10;

// These can be any CSS easing, such as 'linear' or 'cubic-bezier(0.3, 0, 0.3, 1)'

/** The computer moving a piece from its holding to the board */
export const PLAY_EASING = 'ease-in-out';
/** A piece settling onto its square when it's dropped */
export const DROP_EASING = 'ease-in-out';
/** Pieces getting bumped */
export const BUMP_EASING = 'ease-in-out';
/** Pieces shrinking to a dot, after being bumped off the board */
export const SHRINK_EASING = 'ease-in-out';
/** Dots going back to their holding */
export const ARC_EASING = 'ease-in';
/** The board fading its focus to the graduating pieces, and back. Also for `HIGHLIGHT_MS`. */
export const FOCUS_EASING = 'ease-in-out';
/** Graduating pieces getting bigger on their square */
export const CELEBRATE_EASING = 'ease-in-out';
/** The rings that spread out from graduating pieces */
export const RING_EASING = 'ease-in-out';
/** Graduated pieces going back to their holding */
export const GRADUATE_EASING = 'ease-in';

const ARC_STEPS = 32;
/** The width of the board's border, in squares. This matches `--border` in the CSS. */
const BORDER_SQUARES = 0.45;

/** In pixels, relative to the viewport */
export type Point = { x: number; y: number };

/** Identifies the element in a holding that pieces move to and from */
export function getHoldingId(player: Player, pieceType: PieceType): string {
  return `${player}-${pieceType}`;
}

export function getHoldingRect(player: Player, pieceType: PieceType): DOMRect | null {
  const element = document.querySelector(`[data-holding="${getHoldingId(player, pieceType)}"]`);
  return element?.getBoundingClientRect() ?? null;
}

export function getCenter(rect: DOMRect): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** The center of a square. It can also be off the board. */
export function getSquareCenter(squares: DOMRect, boardSize: number, { x, y }: Coordinate): Point {
  const squareSize = squares.width / boardSize;
  return { x: squares.left + (x + 0.5) * squareSize, y: squares.top + (y + 0.5) * squareSize };
}

/**
 * Where a piece ends up when it's bumped off the board, before it goes back to its holding. That's in
 * the board's border, instead of a whole square away, so that it stays on the screen on a phone.
 */
export function getOffBoardCoordinate(from: Coordinate, dx: number, dy: number): Coordinate {
  return { x: from.x + dx * 0.65, y: from.y + dy * 0.65 };
}

// Pieces move at the same average speed no matter how far they're going

export function getPlayMs(from: Point, to: Point, squareSize: number): number {
  return (getDistance(from, to) / squareSize / PLAY_SQUARES_PER_SECOND) * 1000;
}

export function getGraduateMs(from: Point, to: Point, squareSize: number): number {
  return (getDistance(from, to) / squareSize / GRADUATE_SQUARES_PER_SECOND) * 1000;
}

/** Around a circle, from one angle to another. Angles are in radians. */
export type Arc = { center: Point; radius: number; startAngle: number; turn: number; ms: number };

/**
 * The path of a piece that goes back to its holding after being bumped off the board. It's part of a
 * circle that goes through both points, with a radius of the board's width. There are two circles
 * like that. This uses the one whose center is closer to the center of the board, so the path curves
 * around the outside.
 */
export function getArc(from: Point, to: Point, squares: DOMRect, boardSize: number): Arc {
  const squareSize = squares.width / boardSize;
  const distance = getDistance(from, to);
  // A circle can't go through points that are further apart than its diameter
  const radius = Math.max(squareSize * (boardSize + 2 * BORDER_SQUARES), distance / 2);

  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const middleToCenter = Math.sqrt(radius ** 2 - (distance / 2) ** 2);
  const perpendicular = {
    x: ((from.y - to.y) / distance) * middleToCenter,
    y: ((to.x - from.x) / distance) * middleToCenter,
  };
  const boardCenter = getCenter(squares);
  const [center] = [
    { x: middle.x + perpendicular.x, y: middle.y + perpendicular.y },
    { x: middle.x - perpendicular.x, y: middle.y - perpendicular.y },
  ].sort((a, b) => getDistance(a, boardCenter) - getDistance(b, boardCenter)) as [Point, Point];

  const startAngle = Math.atan2(from.y - center.y, from.x - center.x);
  const endAngle = Math.atan2(to.y - center.y, to.x - center.x);
  // Go the short way around the circle, which is less than half a turn
  const fullTurn = 2 * Math.PI;
  const turn = ((endAngle - startAngle + 3 * Math.PI) % fullTurn) - Math.PI;

  const length = (Math.abs(turn) * radius) / squareSize;
  const ms = (length / ARC_SQUARES_PER_SECOND) * 1000;
  return { center, radius, startAngle, turn, ms };
}

/** Evenly spaced points along an arc, from its start to its end */
export function getArcPoints({ center, radius, startAngle, turn }: Arc): Point[] {
  return Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
    const angle = startAngle + (turn * i) / ARC_STEPS;
    return { x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) };
  });
}

function getDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}
