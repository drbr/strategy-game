export type PieceType = 'small' | 'large';
export type Player = 'A' | 'B';
export type Piece = { type: PieceType; owner: Player };

export type PlayerHolding = { [P in PieceType]: number };
export type PlayerHoldings = { [P in Player]: PlayerHolding };

export type GameBoard = (Piece | null)[][];

export type Coordinate = [number, number];

export type GameState = {
  boardSize: number;
  board: GameBoard;
  playerHoldings: PlayerHoldings;
  actionQueue: GameAction[];
} & ({ completed: false; nextTurn: Player } | { completed: true; winner: Player });

export type PlacePieceAction = { piece: Piece; location: Coordinate };

export type AdjacentPieceSet = { location: Coordinate; piece: Piece }[];
export type GraduateAction = AdjacentPieceSet;

export type GameAction = { player: Player } & (
  | ({ type: 'placePiece' } & PlacePieceAction)
  | ({ type: 'graduate' } & GraduateAction)
);

export type GameActionType = GameAction['type'];
