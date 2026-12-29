import { Coordinate, DecisionState, GameBoard } from '../GameModel';
import { classes, isSameLocation } from './Board';

/** What the player has picked so far. A single piece is null until they click one on the board. */
export type GraduationChoice =
  | { type: 'line'; pieces: Coordinate[] }
  | { type: 'singlePiece'; location: Coordinate | null };

type Props = {
  board: GameBoard;
  candidates: DecisionState['candidates'];
  choice: GraduationChoice | null;
  onChoose: (choice: GraduationChoice) => void;
  onConfirm: () => void;
};

export function GraduationChooser({ board, candidates, choice, onChoose, onConfirm }: Props) {
  const canConfirm = choice?.type === 'line' || (choice?.type === 'singlePiece' && choice.location);
  const isChoosingPiece = choice?.type === 'singlePiece' && !choice.location;

  return (
    <div className="chooser">
      <div className="chooser-options" role="group" aria-label="Graduation choices">
        {candidates.map((candidate, i) => {
          const isLine = candidate !== 'singlePiece';
          const isSelected = isLine
            ? choice?.type === 'line' && choice.pieces === candidate.pieces
            : choice?.type === 'singlePiece';
          const marked = isLine
            ? candidate.pieces
            : choice?.type === 'singlePiece' && choice.location
              ? [choice.location]
              : [];
          return (
            <button
              key={i}
              type="button"
              className={classes('option', { 'is-selected': isSelected })}
              aria-pressed={isSelected}
              onClick={() =>
                onChoose(
                  isLine
                    ? { type: 'line', pieces: candidate.pieces }
                    : { type: 'singlePiece', location: null },
                )
              }
            >
              <MiniBoard board={board} marked={marked} />
              {isLine ? `Line ${i + 1}` : 'One piece'}
            </button>
          );
        })}
      </div>
      <button type="button" className="primary" disabled={!canConfirm} onClick={onConfirm}>
        {isChoosingPiece ? 'Click a piece on the board' : 'Graduate'}
      </button>
    </div>
  );
}

function MiniBoard({ board, marked }: { board: GameBoard; marked: Coordinate[] }) {
  return (
    <svg className="mini-board" viewBox={`0 0 ${board.length} ${board.length}`} aria-hidden="true">
      {board.flatMap((column, x) =>
        column.map((piece, y) => {
          if (!piece) return null;
          const isMarked = marked.some((location) => isSameLocation(location, { x, y }));
          return (
            <circle
              key={`${x},${y}`}
              cx={x + 0.5}
              cy={y + 0.5}
              r={piece.type === 'large' ? 0.42 : 0.28}
              className={classes(`mini-${piece.owner}`, { 'is-marked': isMarked })}
            />
          );
        }),
      )}
    </svg>
  );
}
