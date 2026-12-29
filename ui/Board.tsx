import { CSSProperties, MouseEvent, RefObject } from 'react';
import { Bump } from '../GameActions';
import { Coordinate, GameBoard, Piece } from '../GameModel';
import { BoardPiece, Motion } from './BoardPiece';
import { BumpArrows, BumpPreview } from './BumpArrows';
import { Spot } from './graduation';
import { Point } from './motion';

export function isSameLocation(a: Coordinate, b: Coordinate): boolean {
  return a.x === b.x && a.y === b.y;
}

type Props = {
  board: GameBoard;
  squaresRef: RefObject<HTMLDivElement | null>;
  /** A piece that's been put on the board, but isn't part of the game state yet */
  placed: { piece: Piece; location: Coordinate; isHeld: boolean } | null;
  bumps: Bump[];
  isBumping: boolean;
  /** The bumps to show arrows for, which can be for a piece that's still being dragged */
  bumpPreview: BumpPreview | null;
  isDragging: boolean;
  /** The square that a dragged piece would land on, if it can be played there */
  dropTarget: Coordinate | null;
  /** Whether the player is choosing what to graduate */
  isChoosing: boolean;
  highlighted: Coordinate[];
  /** The pieces that clicking would choose. These look different from the ones already chosen. */
  hoveredChoice: Coordinate[];
  graduating: Coordinate[];
  /** Whether to fade the pieces that aren't highlighted */
  isFocusedOnHighlighted: boolean;
  canClick: (location: Coordinate) => boolean;
  onClick: (spot: Spot) => void;
  /** Called when the mouse moves over a square or the keyboard focuses it. Null when it leaves. */
  onHover: (spot: Spot | null) => void;
  onBlur: () => void;
};

export function Board(props: Props) {
  const { board, placed, bumps, highlighted, graduating, dropTarget } = props;
  const size = board.length;
  const includes = (locations: Coordinate[], location: Coordinate) =>
    locations.some((other) => isSameLocation(other, location));

  const squares: Coordinate[] = board.flatMap((_, y) => board.map((_, x) => ({ x, y })));

  return (
    <div
      className={classes('board', {
        'is-dragging': props.isDragging,
        'is-choosing': props.isChoosing,
      })}
      style={{ '--size': size } as CSSProperties}>
      <div className="squares" ref={props.squaresRef}>
        {squares.map((location) => {
          const { x, y } = location;
          const isPlaced = placed !== null && isSameLocation(placed.location, location);
          const piece = isPlaced ? placed.piece : (board[x]?.[y] ?? null);
          return (
            <button
              key={`${x},${y}`}
              type="button"
              className={classes('square', {
                'square-highlighted': includes(highlighted, location),
                'square-hovered': includes(props.hoveredChoice, location),
                'square-target': dropTarget !== null && isSameLocation(dropTarget, location),
              })}
              disabled={!props.canClick(location)}
              onClick={(event) => {
                // Clicks from the keyboard have no position
                const offset = event.detail === 0 ? null : getOffset(event);
                props.onClick({ location, offset });
              }}
              onMouseEnter={(event) => props.onHover({ location, offset: getOffset(event) })}
              onMouseMove={(event) => props.onHover({ location, offset: getOffset(event) })}
              onMouseLeave={() => props.onHover(null)}
              onFocus={(event) => {
                // Clicking with the mouse also focuses the square, but that's already hovered
                if (event.currentTarget.matches(':focus-visible')) {
                  props.onHover({ location, offset: null });
                }
              }}
              onBlur={props.onBlur}
              aria-label={describeSquare(location, piece)}
              data-square={`${x},${y}`}
            />
          );
        })}

        {squares.map((location) => {
          const { x, y } = location;
          const piece = board[x]?.[y];
          if (!piece) return null;
          const bump = bumps.find(({ from }) => isSameLocation(from, location));
          return (
            <BoardPiece
              key={`${x},${y}`}
              piece={piece}
              location={location}
              boardSize={size}
              motion={
                includes(graduating, location)
                  ? { type: 'graduate' }
                  : props.isBumping && bump && placed
                    ? getBumpMotion(bump, placed.location)
                    : null
              }
              className={classes('board-piece', {
                'is-faded': props.isFocusedOnHighlighted && !includes(highlighted, location),
              })}
            />
          );
        })}

        {placed && (
          <BoardPiece
            piece={placed.piece}
            location={placed.location}
            boardSize={size}
            motion={placed.isHeld ? { type: 'play' } : null}
            className={classes('board-piece', { 'is-dropped': !placed.isHeld })}
          />
        )}

        <BumpArrows boardSize={size} preview={props.bumpPreview} />
      </div>
    </div>
  );
}

/** The mouse's distance from the middle of the square, in squares */
function getOffset({ currentTarget, clientX, clientY }: MouseEvent<HTMLElement>): Point {
  const { left, top, width, height } = currentTarget.getBoundingClientRect();
  return { x: (clientX - left) / width - 0.5, y: (clientY - top) / height - 0.5 };
}

/** Bumped pieces always move directly away from the placed piece */
function getBumpMotion({ from, to }: Bump, origin: Coordinate): Motion {
  const dx = from.x - origin.x;
  const dy = from.y - origin.y;
  return { type: 'bump', dx, dy, isOffBoard: to === null };
}

function describeSquare({ x, y }: Coordinate, piece: Piece | null): string {
  const contents = piece
    ? `${piece.type} ${piece.owner === 'A' ? 'orange' : 'gray'} piece`
    : 'empty';
  return `Column ${x + 1}, row ${y + 1}: ${contents}`;
}

export function classes(base: string, conditional: Record<string, boolean>): string {
  const active = Object.keys(conditional).filter((name) => conditional[name]);
  return [base, ...active].join(' ');
}
