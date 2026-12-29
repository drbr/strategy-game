import { CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import {
  doNextAction,
  enqueueAction,
  getAdacentPieceLinesOnBoard,
  getAllPiecesOnBoardForPlayer,
  getBumps,
  isPlacePieceActionValid,
} from '../GameActions';
import {
  Coordinate,
  GameAction,
  GameState,
  PieceInventory,
  PieceType,
  PlacePieceAction,
  Player,
} from '../GameModel';
import { Board, classes, isSameLocation } from './Board';
import { BumpPreview } from './BumpArrows';
import {
  GraduationChoice,
  Spot,
  getChoiceAt,
  getChoicesFor,
  getChosenPieces,
  isSameChoice,
} from './graduation';
import { Holding } from './Holding';
import {
  ARC_DELAY_MS,
  BUMP_DELAY_MS,
  BUMP_MS,
  CELEBRATE_EASING,
  COMPUTER_HOLD_MS,
  COMPUTER_THINKING_MS,
  DROP_EASING,
  FOCUS_EASING,
  FOCUS_MS,
  GRADUATE_DELAY_MS,
  HIGHLIGHT_MS,
  RING_EASING,
  getArc,
  getCenter,
  getHoldingRect,
  getOffBoardCoordinate,
  getPlayMs,
  getGraduateMs,
  getSquareCenter,
} from './motion';
import { ChooseAction } from './opponents';
import { PieceToken } from './PieceToken';
import { COMPUTER, HUMAN } from './players';
import { useDrag } from './useDrag';

/** The animation settings that the CSS uses */
const ANIMATION_STYLE = {
  '--focus-ms': `${FOCUS_MS}ms`,
  '--focus-easing': FOCUS_EASING,
  '--highlight-ms': `${HIGHLIGHT_MS}ms`,
  '--drop-easing': DROP_EASING,
  '--celebrate-easing': CELEBRATE_EASING,
  '--ring-easing': RING_EASING,
} as CSSProperties;

/**
 * Plays a game from any starting state.
 *
 * Everything on screen comes from the `GameState`, plus what the human is in the middle of doing.
 * The next action in the state's queue is what's being animated. When its animation is done, the
 * action is applied.
 */
export function Game({
  initialState,
  chooseAction,
}: {
  initialState: GameState;
  /** How the computer decides what to do. It can change in the middle of the game. */
  chooseAction: ChooseAction;
}) {
  const [game, setGame] = useState(initialState);
  const [selected, setSelected] = useState<PieceType | null>(null);
  const [hovered, setHovered] = useState<Spot | null>(null);
  const [choice, setChoice] = useState<GraduationChoice | null>(null);
  /** Whether they just clicked the hovered square, and haven't left it since then */
  const [isHoverDone, setIsHoverDone] = useState(false);
  /**
   * How far along the computer's action is. There's no progress for it until its piece arrives over
   * its square. Once the piece is dropped, everything is the same as for the human.
   */
  const [progress, setProgress] = useState<{
    action: GameAction;
    step: 'arrived' | 'dropped';
  } | null>(null);
  const squaresRef = useRef<HTMLDivElement>(null);

  const action = game.completed ? undefined : game.actionQueue[0];
  const isHumanTurn = !game.completed && !action && game.nextTurn === HUMAN;
  const canPlace = isHumanTurn && !game.decision;
  const decision = isHumanTurn ? game.decision : null;

  // Move the game along, unless it's waiting for the human
  useEffect(() => {
    if (game.completed) return;
    const timers: number[] = [];
    const schedule = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    const finishAction = () => setGame(doNextAction(game));

    if (action?.type === 'placePiece' && action.player === COMPUTER) {
      const arriveAt = getPlayDuration(game, action, squaresRef.current);
      const dropAt = arriveAt + COMPUTER_HOLD_MS;
      schedule(arriveAt, () => setProgress({ action, step: 'arrived' }));
      schedule(dropAt, () => setProgress({ action, step: 'dropped' }));
      schedule(dropAt + getBumpDuration(game, action, squaresRef.current), finishAction);
    } else if (action) {
      const duration =
        action.type === 'placePiece'
          ? getBumpDuration(game, action, squaresRef.current)
          : getGraduateDuration(game, action.player, getGraduating(action), squaresRef.current);
      schedule(duration, finishAction);
    } else if (game.nextTurn === COMPUTER) {
      const thinking = new AbortController();
      const minimumWait = new Promise<void>((resolve) => schedule(COMPUTER_THINKING_MS, resolve));
      void Promise.all([chooseAction(game, thinking.signal), minimumWait]).then(([chosen]) => {
        if (!thinking.signal.aborted) setGame(enqueueAction(game, chosen));
      });
      return () => {
        thinking.abort();
        timers.forEach((timer) => window.clearTimeout(timer));
      };
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [game, action, chooseAction]);

  const isValidPlacement = useCallback(
    (pieceType: PieceType, location: Coordinate) =>
      canPlace &&
      isPlacePieceActionValid(game, { type: 'placePiece', player: HUMAN, pieceType, location }),
    [game, canPlace],
  );

  const act = useCallback(
    (nextAction: GameAction) => {
      setGame(enqueueAction(game, nextAction));
      setSelected(null);
      setChoice(null);
      // The squares are about to be disabled, so they won't notice when the mouse leaves
      setHovered(null);
    },
    [game],
  );

  const place = useCallback(
    (pieceType: PieceType, location: Coordinate | null) => {
      if (!location || !isValidPlacement(pieceType, location)) return;
      act({ type: 'placePiece', player: HUMAN, pieceType, location });
    },
    [act, isValidPlacement],
  );
  const { drag, startDrag } = useDrag(squaresRef, game.boardSize, place);

  const confirmChoice = () => {
    if (choice?.type === 'line') {
      act({ type: 'graduateLine', player: HUMAN, pieces: choice.pieces });
    } else if (choice) {
      act({ type: 'graduateSinglePiece', player: HUMAN, singlePiece: choice.location });
    }
  };

  // Clicking works as an alternative to dragging: pick a piece, then a square
  const canClickSquare = (location: Coordinate): boolean => {
    if (!decision) return selected !== null && isValidPlacement(selected, location);
    if (game.board[location.x]?.[location.y]?.owner !== HUMAN) return false;
    return decision.candidates.some(
      (candidate) =>
        candidate === 'singlePiece' ||
        candidate.pieces.some((piece) => isSameLocation(piece, location)),
    );
  };
  const clickSquare = (spot: Spot) => {
    if (decision) {
      setChoice(getChoiceAt(decision.candidates, spot, choice));
      // Show what they chose, instead of what clicking again would choose
      setHovered(spot);
      setIsHoverDone(true);
    } else if (selected) {
      place(selected, spot.location);
    }
  };

  const hover = (spot: Spot | null) => {
    if (!spot || !hovered || !isSameLocation(spot.location, hovered.location)) {
      setIsHoverDone(false);
    }
    setHovered(spot);
  };

  // The piece that's on the board but not in the game state yet, because it's still being animated
  const placing = action?.type === 'placePiece' ? action : null;
  // The human's piece has already landed, because they dropped it there
  const computerStep = placing && progress?.action === placing ? progress.step : null;
  const isBumping = placing !== null && (placing.player === HUMAN || computerStep === 'dropped');
  const dropTarget =
    drag?.over && isValidPlacement(drag.pieceType, drag.over) ? drag.over : null;

  const getBumpPreview = (): BumpPreview | null => {
    // Like the human's arrows, the computer's appear when its piece is over the square
    if (placing && computerStep !== 'arrived') return null;
    const pieceType = drag?.pieceType ?? selected;
    const location = drag ? dropTarget : (hovered?.location ?? null);
    const previewed: PlacePieceAction | null =
      placing ??
      (pieceType && location && isValidPlacement(pieceType, location)
        ? { pieceType, location }
        : null);
    return previewed && { origin: previewed.location, bumps: getBumps(game, previewed) };
  };

  const graduating = getGraduating(action);

  /** The pieces that are graduating, or that the human is about to graduate */
  const focused = decision ? getChosenPieces(choice) : graduating;
  const hoveredChoice =
    decision && hovered && !isHoverDone
      ? getChoiceAt(decision.candidates, hovered, choice)
      : null;
  const hasOtherChoices =
    decision !== null &&
    getChosenPieces(choice).some(
      (location) => getChoicesFor(decision.candidates, location).length > 1,
    );

  const getVisibleHolding = (player: Player): PieceInventory => {
    const holding = game.playerHoldings[player];
    if (placing?.player !== player) return holding;
    return { ...holding, [placing.pieceType]: holding[placing.pieceType] - 1 };
  };

  return (
    <main className="game" style={ANIMATION_STYLE}>
      <Holding
        label="Computer"
        player={COMPUTER}
        holding={getVisibleHolding(COMPUTER)}
        isActive={!game.completed && game.nextTurn === COMPUTER}
        controls={null}
      />

      <Board
        board={game.board}
        squaresRef={squaresRef}
        placed={
          placing && {
            piece: { type: placing.pieceType, owner: placing.player },
            location: placing.location,
            isHeld: !isBumping,
          }
        }
        bumps={placing ? getBumps(game, placing) : []}
        isBumping={isBumping}
        bumpPreview={getBumpPreview()}
        isDragging={drag !== null}
        dropTarget={dropTarget}
        isChoosing={decision !== null}
        highlighted={focused.length > 0 ? focused : getWinningPieces(game)}
        hoveredChoice={isSameChoice(hoveredChoice, choice) ? [] : getChosenPieces(hoveredChoice)}
        graduating={graduating}
        isFocusedOnHighlighted={graduating.length > 0}
        canClick={canClickSquare}
        onClick={clickSquare}
        onHover={hover}
        onBlur={() => setHovered((spot) => (spot?.offset ? spot : null))}
      />

      <Holding
        label="You"
        player={HUMAN}
        holding={getVisibleHolding(HUMAN)}
        isActive={!game.completed && game.nextTurn === HUMAN}
        controls={
          canPlace
            ? {
                selected,
                dragging: drag?.pieceType ?? null,
                onSelect: (type) => setSelected(selected === type ? null : type),
                onPointerDown: startDrag,
              }
            : null
        }
      />

      <div className="controls">
        <p className={classes('status', { 'is-final': game.completed })} role="status">
          {getStatus(game, selected !== null, hasOtherChoices)}
        </p>
        {decision && (
          <button type="button" className="primary" disabled={!choice} onClick={confirmChoice}>
            Graduate
          </button>
        )}
      </div>

      {drag && (
        <div
          className="drag-piece"
          style={{ left: drag.pointer.x, top: drag.pointer.y, width: drag.squareSize }}
        >
          <PieceToken piece={{ type: drag.pieceType, owner: HUMAN }} />
        </div>
      )}
    </main>
  );
}

function getGraduating(action: GameAction | undefined): Coordinate[] {
  if (action?.type === 'graduateLine') return action.pieces;
  return action?.type === 'graduateSinglePiece' ? [action.singlePiece] : [];
}

type PlaceAction = PlacePieceAction & { player: Player };

/** How long it takes to move a piece from the holding to its square, in milliseconds */
function getPlayDuration(
  game: GameState,
  { player, pieceType, location }: PlaceAction,
  squaresElement: HTMLElement | null,
): number {
  const holding = getHoldingRect(player, pieceType);
  const squares = squaresElement?.getBoundingClientRect();
  if (!holding || !squares) return 0;
  const to = getSquareCenter(squares, game.boardSize, location);
  return getPlayMs(getCenter(holding), to, squares.width / game.boardSize);
}

/** How long until every graduating piece has arrived in the holding */
function getGraduateDuration(
  game: GameState,
  player: Player,
  graduating: Coordinate[],
  squaresElement: HTMLElement | null,
): number {
  const holding = getHoldingRect(player, 'large');
  const squares = squaresElement?.getBoundingClientRect();
  if (!holding || !squares) return GRADUATE_DELAY_MS;
  const returnDurations = graduating.map((location) => {
    const from = getSquareCenter(squares, game.boardSize, location);
    return getGraduateMs(from, getCenter(holding), squares.width / game.boardSize);
  });
  return GRADUATE_DELAY_MS + Math.max(0, ...returnDurations);
}

/** How long until every bumped piece has arrived, including back in the holdings */
function getBumpDuration(
  game: GameState,
  action: PlaceAction,
  squaresElement: HTMLElement | null,
): number {
  const squares = squaresElement?.getBoundingClientRect();
  if (!squares) return BUMP_DELAY_MS + BUMP_MS;
  const returnDurations = getBumps(game, action).map(({ piece, from, to }) => {
    const holding = getHoldingRect(piece.owner, piece.type);
    if (to || !holding) return 0;
    const { x, y } = action.location;
    const offBoard = getOffBoardCoordinate(from, from.x - x, from.y - y);
    const start = getSquareCenter(squares, game.boardSize, offBoard);
    return ARC_DELAY_MS + getArc(start, getCenter(holding), squares, game.boardSize).ms;
  });
  return BUMP_DELAY_MS + BUMP_MS + Math.max(0, ...returnDurations);
}

/** The pieces that won the game: either lines of large pieces, or else all of the pieces */
function getWinningPieces(game: GameState): Coordinate[] {
  if (!game.completed) return [];
  const winners: Player[] = game.winner === 'tie' ? ['A', 'B'] : [game.winner];
  return winners.flatMap((player) => {
    const lines = getAdacentPieceLinesOnBoard(game, player).filter((line) =>
      line.every(({ x, y }) => game.board[x]?.[y]?.type === 'large'),
    );
    return lines.length > 0
      ? lines.flat()
      : getAllPiecesOnBoardForPlayer(game, player).map(({ location }) => location);
  });
}

function getStatus(game: GameState, hasSelection: boolean, hasOtherChoices: boolean): string {
  if (game.completed) {
    if (game.winner === 'tie') return "It's a tie!";
    return game.winner === HUMAN ? 'You win!' : 'The computer wins.';
  }

  const action = game.actionQueue[0];
  const isHuman = game.nextTurn === HUMAN;
  if (action && action.type !== 'placePiece') {
    const what = action.type === 'graduateLine' ? 'a line' : 'one piece';
    return isHuman ? `You graduate ${what}!` : `The computer graduates ${what}.`;
  }
  if (!isHuman) return action ? 'The computer plays.' : 'The computer is thinking…';
  if (action) return 'Bump!';
  if (hasOtherChoices) return 'Pick a piece again for other options.';
  if (game.decision) return 'Choose what to graduate.';
  if (hasSelection) return 'Choose a square for your piece.';
  return 'Your turn. Drag a piece onto the board.';
}
