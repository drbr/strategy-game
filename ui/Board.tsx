import { CSSProperties, RefObject } from 'react';
import { Bump } from '../GameActions';
import { Coordinate, GameBoard, Piece } from '../GameModel';
import { BoardPiece, Motion } from './BoardPiece';
import { BumpArrows, BumpPreview } from './BumpArrows';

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
  easing: string;
  /** The bumps to show arrows for, which can be for a piece that's still being dragged */
  bumpPreview: BumpPreview | null;
  isDragging: boolean;
  /** The square that a dragged piece would land on, if it can be played there */
  dropTarget: Coordinate | null;
  highlighted: Coordinate[];
  graduating: Coordinate[];
  /** Whether to fade the pieces that aren't highlighted */
  isFocusedOnHighlighted: boolean;
  canClick: (location: Coordinate) => boolean;
  onClick: (location: Coordinate) => void;
  /** Called when the mouse or keyboard focus moves to a square, or with null when it leaves */
  onHover: (location: Coordinate | null) => void;
};

export function Board(props: Props) {
  const { board, placed, bumps, highlighted, graduating, dropTarget } = props;
  const size = board.length;
  const includes = (locations: Coordinate[], location: Coordinate) =>
    locations.some((other) => isSameLocation(other, location));

  const squares: Coordinate[] = board.flatMap((_, y) => board.map((_, x) => ({ x, y })));

  return (
    <div
      className={classes('board', { 'is-dragging': props.isDragging })}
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
                'square-target': dropTarget !== null && isSameLocation(dropTarget, location),
              })}
              disabled={!props.canClick(location)}
              onClick={() => props.onClick(location)}
              onMouseEnter={() => props.onHover(location)}
              onMouseLeave={() => props.onHover(null)}
              onFocus={() => props.onHover(location)}
              onBlur={() => props.onHover(null)}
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
              easing={props.easing}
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
            easing={props.easing}
            className={classes('board-piece', { 'is-dropped': !placed.isHeld })}
          />
        )}

        <BumpArrows boardSize={size} preview={props.bumpPreview} />
      </div>
    </div>
  );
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
