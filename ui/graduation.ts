import { Coordinate, DecisionState } from '../GameModel';
import { isSameLocation } from './Board';
import { Point } from './motion';

/**
 * When a piece can be graduated either in a line or by itself, this is how close to the middle of
 * its square the mouse has to be to choose only that piece, in squares. The rest of the square
 * chooses the line. This is slightly bigger than a small piece.
 */
export const SINGLE_PIECE_RADIUS = 0.28;

/** What the player has picked to graduate */
export type GraduationChoice =
  | { type: 'line'; pieces: Coordinate[] }
  | { type: 'singlePiece'; location: Coordinate };

/** A place on the board that the player is pointing at */
export type Spot = {
  location: Coordinate;
  /** The distance from the middle of the square, in squares. Null when using the keyboard. */
  offset: Point | null;
};

/**
 * Returns what clicking a spot on the board chooses, which is also what gets highlighted when
 * hovering over it. The square has to have one of the player's pieces.
 *
 * If the piece is already part of the current choice, this is the next choice that includes it, so
 * clicking a piece repeatedly goes through all of them. Otherwise it depends on where in the square
 * the spot is:
 * - The middle is for the piece by itself, if that's possible.
 * - Lines in different directions each get the parts of the square that are closest to them.
 * - Lines that overlap in the same direction, as in four in a row, get the squares closest to their
 *   middle.
 */
export function getChoiceAt(
  candidates: DecisionState['candidates'],
  { location, offset }: Spot,
  current: GraduationChoice | null,
): GraduationChoice | null {
  const choices = getChoicesFor(candidates, location);
  const currentIndex = choices.findIndex((choice) => isSameChoice(choice, current));
  if (currentIndex >= 0 || !offset) return choices[(currentIndex + 1) % choices.length] ?? null;

  const single = choices.find((choice) => choice.type === 'singlePiece') ?? null;
  if (single && Math.hypot(offset.x, offset.y) < SINGLE_PIECE_RADIUS) return single;
  const lines = choices.flatMap((choice) => (choice.type === 'line' ? [choice.pieces] : []));
  const pieces = getClosestLine(lines, { x: location.x + offset.x, y: location.y + offset.y });
  return pieces ? { type: 'line', pieces } : single;
}

/** Returns every choice that includes the piece */
export function getChoicesFor(
  candidates: DecisionState['candidates'],
  location: Coordinate,
): GraduationChoice[] {
  return candidates.flatMap((candidate): GraduationChoice[] => {
    if (candidate === 'singlePiece') return [{ type: 'singlePiece', location }];
    const isIncluded = candidate.pieces.some((piece) => isSameLocation(piece, location));
    return isIncluded ? [{ type: 'line', pieces: candidate.pieces }] : [];
  });
}

export function isSameChoice(a: GraduationChoice | null, b: GraduationChoice | null): boolean {
  const piecesA = getChosenPieces(a);
  const piecesB = getChosenPieces(b);
  return (
    a?.type === b?.type &&
    piecesA.length === piecesB.length &&
    piecesA.every((piece, i) => isSameLocation(piece, piecesB[i]!))
  );
}

export function getChosenPieces(choice: GraduationChoice | null): Coordinate[] {
  if (choice?.type === 'line') return choice.pieces;
  return choice ? [choice.location] : [];
}

function getClosestLine(lines: Coordinate[][], point: Point): Coordinate[] | null {
  const measured = lines.map((pieces) => {
    const start = pieces[0]!;
    const end = pieces.at(-1)!;
    const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    return {
      pieces,
      toLine: getDistanceToSegment(point, start, end),
      toMiddle: Math.hypot(point.x - middle.x, point.y - middle.y),
    };
  });
  measured.sort((a, b) => {
    const difference = a.toLine - b.toLine;
    // Overlapping lines are the same distance away, apart from rounding errors
    return Math.abs(difference) > 1e-9 ? difference : a.toMiddle - b.toMiddle;
  });
  return measured[0]?.pieces ?? null;
}

function getDistanceToSegment(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy || 1;
  const along = ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared;
  const closest = Math.min(1, Math.max(0, along));
  return Math.hypot(point.x - start.x - closest * dx, point.y - start.y - closest * dy);
}
