type Piece = 'small' | 'large';

type GameBoard<Size extends number> = Piece[Size][Size];

type Coordinate = [number][number];

type Player = 'A' | 'B';

type PlayerHolding = { [P in Piece]: number };

type PlayerHoldings = { [P in Player]: PlayerHolding };

type GameState<Size extends number> = {
  board: GameBoard<Size>;
  playerHoldings: PlayerHoldings;
} & ({ completed: false; nextTurn: Player } | { completed: true; winner: Player });

type PlacePieceAction = { piece: Piece; location: Coordinate };
type Action = { player: Player } & (
  | ({ type: 'placePiece' } & PlacePieceAction)
  | ({ type: 'bump' } & PlacePieceAction)
  | { type: 'graduate'; pieces: Piece[] }
);
