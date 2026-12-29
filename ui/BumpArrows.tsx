import { CSSProperties, useEffect, useState } from 'react';
import { Bump } from '../GameActions';
import { Coordinate } from '../GameModel';

/** How far an arrow goes when its piece leaves the board, ending in the board's border */
const OFF_BOARD_LENGTH = 0.8;
const HEAD_LENGTH = 0.24;
const HEAD_WIDTH = 0.32;

const FADE_MS = 100;

/** The bumps caused by a piece at `origin` */
export type BumpPreview = { origin: Coordinate; bumps: Bump[] };

/**
 * Shows an arrow for each bump, from the piece's square to where it will land. When the preview
 * changes, the old arrows fade out while the new ones fade in.
 */
export function BumpArrows({
  boardSize,
  preview,
}: {
  boardSize: number;
  preview: BumpPreview | null;
}) {
  // Includes previews that are no longer current, until they've faded out
  const [shown, setShown] = useState<BumpPreview[]>([]);
  const currentKey = preview && getKey(preview);
  if (preview && !shown.some((other) => getKey(other) === currentKey)) {
    setShown([...shown, preview]);
  }

  return shown.map((other) => {
    const key = getKey(other);
    return (
      <ArrowSet
        key={key}
        boardSize={boardSize}
        preview={other}
        isLeaving={key !== currentKey}
        onGone={() => setShown((current) => current.filter((item) => getKey(item) !== key))}
      />
    );
  });
}

/** Previews with the same key have identical arrows */
function getKey({ origin, bumps }: BumpPreview): string {
  return [origin, ...bumps.map(({ from }) => from)].map(({ x, y }) => `${x},${y}`).join(' ');
}

function ArrowSet({
  boardSize,
  preview: { origin, bumps },
  isLeaving,
  onGone,
}: {
  boardSize: number;
  preview: BumpPreview;
  isLeaving: boolean;
  onGone: () => void;
}) {
  useEffect(() => {
    if (!isLeaving) return;
    const timer = window.setTimeout(onGone, FADE_MS);
    return () => window.clearTimeout(timer);
    // onGone is left out because it changes on every render, which would restart the timer
  }, [isLeaving]);

  return (
    <svg
      className={isLeaving ? 'arrows is-leaving' : 'arrows'}
      style={{ '--fade-ms': `${FADE_MS}ms` } as CSSProperties}
      viewBox={`0 0 ${boardSize} ${boardSize}`}
      aria-hidden="true"
    >
      {bumps.map(({ from, to }) => {
        const dx = from.x - origin.x;
        const dy = from.y - origin.y;
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        // Diagonal arrows are longer, because the squares are further apart
        const length = (to ? 1 : OFF_BOARD_LENGTH) * Math.hypot(dx, dy);
        const neck = length - HEAD_LENGTH;
        return (
          <path
            key={`${from.x},${from.y}`}
            className={to ? 'arrow' : 'arrow arrow-off'}
            transform={`translate(${from.x + 0.5} ${from.y + 0.5}) rotate(${angle})`}
            d={`M0 -0.05 H${neck} V${-HEAD_WIDTH / 2} L${length} 0 L${neck} ${HEAD_WIDTH / 2} V0.05 H0 Z`}
          />
        );
      })}
    </svg>
  );
}
