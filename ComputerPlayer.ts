import {
  getAllPiecesOnBoardForPlayer,
  isGraduateLineActionValid,
  isGraduateSinglePieceActionValid,
  isPlacePieceActionValid,
} from './GameActions';
import { GameAction, GameState, PieceType, Player } from './GameModel';

const PIECE_TYPES: PieceType[] = ['small', 'large'];

/** Returns every action that the player whose turn it is could take. */
export function getValidActions(game: GameState): GameAction[] {
  if (game.completed) return [];
  const player = game.nextTurn;
  return game.decision
    ? getGraduateActions(game, player, game.decision.candidates)
    : getPlaceActions(game, player);
}

function getPlaceActions(game: GameState, player: Player): GameAction[] {
  return PIECE_TYPES.flatMap((pieceType) =>
    game.board.flatMap((column, x) =>
      column.flatMap((_, y) => {
        const action = { type: 'placePiece', player, pieceType, location: { x, y } } as const;
        return isPlacePieceActionValid(game, action) ? [action] : [];
      }),
    ),
  );
}

function getGraduateActions(
  game: GameState,
  player: Player,
  candidates: NonNullable<GameState['decision']>['candidates'],
): GameAction[] {
  return candidates.flatMap((candidate): GameAction[] => {
    if (candidate !== 'singlePiece') {
      const action = { type: 'graduateLine', player, pieces: candidate.pieces } as const;
      return isGraduateLineActionValid(game, action) ? [action] : [];
    }
    return getAllPiecesOnBoardForPlayer(game, player).flatMap(({ location }) => {
      const action = { type: 'graduateSinglePiece', player, singlePiece: location } as const;
      return isGraduateSinglePieceActionValid(game, action) ? [action] : [];
    });
  });
}

/** Picks a random valid action. `random` returns a number in [0, 1), like `Math.random`. */
export function chooseComputerAction(
  game: GameState,
  random: () => number = Math.random,
): GameAction {
  const actions = getValidActions(game);
  const action = actions[Math.floor(random() * actions.length)];
  if (!action) throw new Error('There are no valid actions to choose from');
  return action;
}
