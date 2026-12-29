import { Piece } from '../GameModel';

/** Fills its container, which should be the size of a board square. */
export function PieceToken({ piece }: { piece: Piece }) {
  return <span className={`token token-${piece.type} token-${piece.owner}`} />;
}
