export type PieceType = 'small' | 'large';
export type Player = 'A' | 'B';
export type Piece = { type: PieceType; owner: Player };

export type PieceInventory = { [P in PieceType]: number };
export type PlayerHoldings = { [P in Player]: PieceInventory };

export type GameBoard = (Piece | null)[][];
export type Coordinate = { x: number; y: number };

export type PlacePieceAction = { pieceType: PieceType; location: Coordinate };
export type UpgradeLineAction = { pieces: Coordinate[] };
export type UpgradeSinglePieceAction = { singlePiece: Coordinate };
export type GameAction = { player: Player } & (
  | ({ type: 'placePiece' } & PlacePieceAction)
  | ({ type: 'upgradeLine' } & UpgradeLineAction)
  | ({ type: 'upgradeSinglePiece' } & UpgradeSinglePieceAction)
);
export type GameActionType = GameAction['type'];

/**
 * A choice that the player whose turn it is must make before play can continue. The candidates are
 * all of their valid choices; 'singlePiece' means any one of their pieces on the board.
 */
export type DecisionState = {
  type: 'chooseUpgradeCandidate';
  candidates: (UpgradeLineAction | 'singlePiece')[];
};
export type DecisionType = DecisionState['type'];

/**
 * While the game is in progress, `nextTurn` is the only player who can act. If there is a decision
 * pending, that's the player who needs to make it. Once the game is completed, `winner` is 'tie'
 * if both players won on the same move.
 */
export type GameState = {
  boardSize: number;
  board: GameBoard;
  playerHoldings: PlayerHoldings;
  actionQueue: GameAction[];
} & ({ completed: false; nextTurn: Player } | { completed: true; winner: Player | 'tie' }) & {
    decision: DecisionState | null;
  };
