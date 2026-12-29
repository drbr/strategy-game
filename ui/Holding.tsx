import { PointerEvent } from 'react';
import { PieceInventory, PieceType, Player } from '../GameModel';
import { classes } from './Board';
import { getHoldingId } from './motion';
import { PieceToken } from './PieceToken';

const PIECE_TYPES: PieceType[] = ['small', 'large'];

type Props = {
  label: string;
  player: Player;
  holding: PieceInventory;
  isActive: boolean;
  /** Set only if the player can pick up these pieces */
  controls: {
    selected: PieceType | null;
    dragging: PieceType | null;
    onSelect: (pieceType: PieceType) => void;
    onPointerDown: (event: PointerEvent, pieceType: PieceType) => void;
  } | null;
};

/** The pieces that a player has in hand: one of each type, with a count. */
export function Holding({ label, player, holding, isActive, controls }: Props) {
  return (
    <section className={classes('holding', { 'is-active': isActive })} aria-label={label}>
      <h2>{label}</h2>
      {PIECE_TYPES.map((type) => {
        // A piece that's being dragged has already left the holding
        const count = holding[type] - (controls?.dragging === type ? 1 : 0);
        return (
          <button
            key={type}
            type="button"
            className={classes(`holding-stack holding-${type}`, {
              'is-empty': count === 0,
              'is-selected': controls?.selected === type,
            })}
            disabled={!controls || holding[type] === 0}
            onClick={() => controls?.onSelect(type)}
            onPointerDown={(event) => {
              // Unlike clicks, these events still happen when the button is disabled
              if (holding[type] > 0) controls?.onPointerDown(event, type);
            }}
            aria-label={`${type} pieces: ${count}`}
          >
            <span className="holding-piece" data-holding={getHoldingId(player, type)}>
              <PieceToken piece={{ type, owner: player }} />
            </span>
            <span className="holding-count">{count}</span>
          </button>
        );
      })}
    </section>
  );
}
