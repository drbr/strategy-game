export type PieceType = 'small' | 'large';
export type Player = 'A' | 'B';
export type Piece = { type: PieceType; owner: Player };

export type PieceInventory = { [P in PieceType]: number };
export type PlayerHoldings = { [P in Player]: PieceInventory };

export type GameBoard = (Piece | null)[][];

export type Coordinate = { x: number; y: number };

export type GameState = {
  boardSize: number;
  board: GameBoard;
  playerHoldings: PlayerHoldings;
  actionQueue: GameAction[];
} & ({ completed: false; nextTurn: Player } | { completed: true; winner: Player });

export type PlacePieceAction = { piece: Piece; location: Coordinate };

export type GraduateAction = { pieces: Coordinate[] };

export type GameAction = { player: Player } & (
  | ({ type: 'placePiece' } & PlacePieceAction)
  | ({ type: 'graduate' } & GraduateAction)
);

export type GameActionType = GameAction['type'];
