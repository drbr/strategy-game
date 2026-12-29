export type PieceType = 'small' | 'large';
export type Player = 'A' | 'B';
export type Piece = { type: PieceType; owner: Player };

export type PieceInventory = { [P in PieceType]: number };
export type PlayerHoldings = { [P in Player]: PieceInventory };

export type GameBoard = (Piece | null)[][];
export type Coordinate = { x: number; y: number };

export type PlacePieceAction = { piece: Piece; location: Coordinate };
export type GraduateLineAction = { pieces: Coordinate[] };
export type GraduateSinglePieceAction = { singlePiece: Coordinate };
export type GameAction = { player: Player } & (
  | ({ type: 'placePiece' } & PlacePieceAction)
  | ({ type: 'graduateLine' } & GraduateLineAction)
  | ({ type: 'graduateSinglePiece' } & GraduateSinglePieceAction)
);
export type GameActionType = GameAction['type'];

export type DecisionState = {
  type: 'chooseGraduationCandidate';
  candidates: (GraduateLineAction | 'singlePiece')[];
};
export type DecisionType = DecisionState['type'];

export type GameState = {
  boardSize: number;
  board: GameBoard;
  playerHoldings: PlayerHoldings;
  actionQueue: GameAction[];
} & ({ completed: false; nextTurn: Player } | { completed: true; winner: Player }) & {
    decision: DecisionState | null;
  };
