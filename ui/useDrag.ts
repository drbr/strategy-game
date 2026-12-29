import { PointerEvent as ReactPointerEvent, RefObject, useEffect, useState } from 'react';
import { Coordinate, PieceType } from '../GameModel';

/** Movement smaller than this is a click, not a drag */
const DRAG_THRESHOLD_PX = 5;

type Point = { x: number; y: number };

export type Drag = {
  pieceType: PieceType;
  /** Where the pointer is, relative to the viewport */
  pointer: Point;
  /** The size of a board square, in pixels */
  squareSize: number;
  /** The board square under the pointer */
  over: Coordinate | null;
};

/**
 * Drags pieces onto the board, with a mouse, pen or finger. `onDrop` gets the square that the piece
 * was dropped on, or null if it was dropped outside of the board.
 */
export function useDrag(
  boardRef: RefObject<HTMLElement | null>,
  boardSize: number,
  onDrop: (pieceType: PieceType, location: Coordinate | null) => void,
) {
  const [pressed, setPressed] = useState<{
    pieceType: PieceType;
    pointerId: number;
    start: Point;
  } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  useEffect(() => {
    if (!pressed) return;
    let isDragging = false;

    const getDrag = (event: PointerEvent): Drag | null => {
      const rect = boardRef.current?.getBoundingClientRect();
      if (!rect) return null;
      const squareSize = rect.width / boardSize;
      const x = Math.floor((event.clientX - rect.left) / squareSize);
      const y = Math.floor((event.clientY - rect.top) / squareSize);
      const isOnBoard = x >= 0 && x < boardSize && y >= 0 && y < boardSize;
      return {
        pieceType: pressed.pieceType,
        pointer: { x: event.clientX, y: event.clientY },
        squareSize,
        over: isOnBoard ? { x, y } : null,
      };
    };

    const stop = () => {
      setPressed(null);
      setDrag(null);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerId !== pressed.pointerId) return;
      const { start } = pressed;
      const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
      if (distance >= DRAG_THRESHOLD_PX) isDragging = true;
      if (isDragging) setDrag(getDrag(event));
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== pressed.pointerId) return;
      if (isDragging) onDrop(pressed.pieceType, getDrag(event)?.over ?? null);
      stop();
    };
    const onCancel = (event: PointerEvent) => {
      if (event.pointerId === pressed.pointerId) stop();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [pressed, boardRef, boardSize, onDrop]);

  const startDrag = (event: ReactPointerEvent, pieceType: PieceType) => {
    if (event.button !== 0 || pressed) return;
    const start = { x: event.clientX, y: event.clientY };
    setPressed({ pieceType, pointerId: event.pointerId, start });
  };

  return { drag, startDrag };
}
