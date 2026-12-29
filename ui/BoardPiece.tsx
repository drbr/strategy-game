import { CSSProperties, useLayoutEffect, useRef } from 'react';
import { Coordinate, Piece } from '../GameModel';
import {
  ARC_DELAY_MS,
  BUMP_DELAY_MS,
  BUMP_MS,
  CELEBRATE_MS,
  FOCUS_MS,
  GRADUATE_DELAY_MS,
  Point,
  SHRINK_DELAY_MS,
  SHRINK_MS,
  getArc,
  getArcPoints,
  getCenter,
  getHoldingRect,
  getOffBoardCoordinate,
  getPlayMs,
  getGraduateMs,
  getSquareCenter,
} from './motion';
import { PieceToken } from './PieceToken';

/** Held pieces look slightly bigger. This matches the pieces that the human drags. */
const HELD_SCALE = 1.1;
/** For pieces that go back to their holding, which speed up as they leave */
const RETURN_EASING = 'ease-in';
/** Makes both types of pieces into dots of about the same size */
const DOT_SCALE = { small: 0.35, large: 0.22 };

export type Motion =
  /** Out of its owner's holding, to be held over its square */
  | { type: 'play' }
  /** One square over. If that's off the board, it goes back to its holding as a dot. */
  | { type: 'bump'; dx: number; dy: number; isOffBoard: boolean }
  /** Turns into a large piece, then goes back to its holding */
  | { type: 'graduate' };

type Props = {
  piece: Piece;
  location: Coordinate;
  boardSize: number;
  className: string;
  motion: Motion | null;
  /** The CSS easing for playing and bumping pieces */
  easing: string;
};

/** A piece on a square of the board. */
export function BoardPiece({ piece, location, boardSize, className, motion, easing }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // The objects are new on every render, so compare them by value to not restart the animation
  const inputs = JSON.stringify({ piece, location, boardSize, motion, easing });

  useLayoutEffect(() => {
    const squares = ref.current?.parentElement?.getBoundingClientRect();
    if (!ref.current || !squares || !motion) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animations = animate(ref.current, squares, motion, {
      piece,
      location,
      boardSize,
      easing,
    });
    return () => animations.forEach((animation) => animation.cancel());
  }, [inputs]);

  return (
    <div
      ref={ref}
      className={motion ? `${className} is-moving is-moving-${motion.type}` : className}
      style={{ '--x': location.x, '--y': location.y } as CSSProperties}
    >
      {motion?.type === 'graduate' && <span className="graduate-rings" />}
      <PieceToken piece={piece} />
      {motion?.type === 'graduate' && piece.type === 'small' && (
        <span className="grown">
          <PieceToken piece={{ ...piece, type: 'large' }} />
        </span>
      )}
    </div>
  );
}

function animate(
  element: HTMLElement,
  squares: DOMRect,
  motion: Motion,
  { piece, location, boardSize, easing }: Pick<
    Props,
    'piece' | 'location' | 'boardSize' | 'easing'
  >,
): Animation[] {
  const squareSize = squares.width / boardSize;
  const home = getSquareCenter(squares, boardSize, location);
  const transformTo = ({ x, y }: Point, scale: number) =>
    `translate(${x - home.x}px, ${y - home.y}px) scale(${scale})`;

  const holding = getHoldingRect(piece.owner, motion.type === 'graduate' ? 'large' : piece.type);
  if (!holding) return [];
  const holdingCenter = getCenter(holding);
  const holdingScale = holding.width / squareSize;
  const inHolding = { transform: transformTo(holdingCenter, holdingScale) };

  switch (motion.type) {
    case 'play':
      return [
        element.animate([inHolding, { transform: transformTo(home, HELD_SCALE) }], {
          duration: getPlayMs(holdingCenter, home, squareSize),
          easing,
          fill: 'forwards',
        }),
      ];

    case 'bump': {
      const { dx, dy } = motion;
      const to = motion.isOffBoard
        ? getOffBoardCoordinate(location, dx, dy)
        : { x: location.x + dx, y: location.y + dy };
      const destination = getSquareCenter(squares, boardSize, to);
      const bump = element.animate(
        [{ transform: 'none' }, { transform: transformTo(destination, 1) }],
        { delay: BUMP_DELAY_MS, duration: BUMP_MS, easing, fill: 'forwards' },
      );
      if (!motion.isOffBoard) return [bump];

      const arc = getArc(destination, holdingCenter, squares, boardSize);
      const bumpedAt = BUMP_DELAY_MS + BUMP_MS;
      const dotScale = DOT_SCALE[piece.type];
      const shrink = element.animate(
        [
          { transform: transformTo(destination, 1) },
          { transform: transformTo(destination, dotScale) },
        ],
        { delay: bumpedAt + SHRINK_DELAY_MS, duration: SHRINK_MS, easing: 'ease-in-out', fill: 'forwards' },
      );
      const keyframes = getArcPoints(arc).map((point) => ({
        transform: transformTo(point, dotScale),
      }));
      return [
        bump,
        shrink,
        element.animate(keyframes, {
          delay: bumpedAt + ARC_DELAY_MS,
          duration: arc.ms,
          easing: RETURN_EASING,
          fill: 'forwards',
        }),
      ];
    }

    case 'graduate': {
      const celebrated = { transform: 'scale(1.1)' };
      return [
        element.animate(
          [{ transform: 'none' }, { transform: 'scale(1.2)', offset: 0.5 }, celebrated],
          { delay: FOCUS_MS, duration: CELEBRATE_MS * 0.7, easing: 'ease-in-out', fill: 'forwards' },
        ),
        element.animate([celebrated, inHolding], {
          delay: GRADUATE_DELAY_MS,
          duration: getGraduateMs(home, holdingCenter, squareSize),
          easing: RETURN_EASING,
          fill: 'forwards',
        }),
      ];
    }
  }
}
