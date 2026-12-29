import { describe, expect, it } from "vitest";
import { getAdjacentPieces, getInitialGameState } from "./GameActions";
import { GameState, Piece } from "./GameModel";

const PIECES: Record<string, Piece | null> = {
  ".": null,
  a: { type: "small", owner: "A" },
  A: { type: "large", owner: "A" },
  b: { type: "small", owner: "B" },
  B: { type: "large", owner: "B" },
};

/** Each string is `board[x]`; lowercase is a small piece, uppercase is large, "." is empty. */
function gameWithBoard(...rows: string[]): GameState {
  return {
    boardSize: rows.length,
    board: rows.map((row) => [...row].map((char) => PIECES[char])),
    playerHoldings: { A: { small: 0, large: 0 }, B: { small: 0, large: 0 } },
    actionQueue: [],
    completed: false,
    nextTurn: "A",
  };
}

const FULL_BOARD = gameWithBoard("aaaa", "aaaa", "aaaa", "aaaa");

describe("getInitialGameState", () => {
  it("creates an empty board whose rows are independent", () => {
    const { board } = getInitialGameState(3, 8);
    expect(board).toEqual([[null, null, null], [null, null, null], [null, null, null]]);

    board[0][1] = PIECES.a;
    expect(board).toEqual([[null, PIECES.a, null], [null, null, null], [null, null, null]]);
  });
});

describe("getAdjacentPieces", () => {
  it.each([
    { name: "along y", rows: ["aaa", "...", "..."], locations: [[0, 0], [0, 1], [0, 2]] },
    { name: "along x", rows: ["a..", "a..", "a.."], locations: [[0, 0], [1, 0], [2, 0]] },
    { name: "on the diagonal", rows: ["a..", ".a.", "..a"], locations: [[0, 0], [1, 1], [2, 2]] },
    { name: "on the anti-diagonal", rows: ["..a", ".a.", "a.."], locations: [[0, 2], [1, 1], [2, 0]] },
  ])("finds a line $name", ({ rows, locations }) => {
    const expected = locations.map((location) => ({ location, piece: PIECES.a }));
    expect(getAdjacentPieces(gameWithBoard(...rows), "A", 3)).toEqual([expected]);
  });

  it("returns overlapping lines separately", () => {
    const game = gameWithBoard("aaaa", "....", "....", "....");
    const locations = getAdjacentPieces(game, "A", 3).map((line) => line.map((p) => p.location));
    expect(locations).toEqual([
      [[0, 0], [0, 1], [0, 2]],
      [[0, 1], [0, 2], [0, 3]],
    ]);
  });

  it("finds every line on a full board", () => {
    // 8 along each axis, and 4 on each diagonal
    expect(getAdjacentPieces(FULL_BOARD, "A", 3)).toHaveLength(24);
  });

  it("does not match lines broken by a gap or an opponent's piece", () => {
    expect(getAdjacentPieces(gameWithBoard("aba", "...", "a.a"), "A", 3)).toEqual([]);
  });

  it("only returns lines owned by the given player", () => {
    const game = gameWithBoard("aaa", "...", "bbb");
    const lines = getAdjacentPieces(game, "B", 3);
    expect(lines).toHaveLength(1);
    expect(lines[0].map((p) => p.piece.owner)).toEqual(["B", "B", "B"]);
  });

  it("matches lines that mix small and large pieces", () => {
    const [line] = getAdjacentPieces(gameWithBoard("aAa", "...", "..."), "A", 3);
    expect(line.map((p) => p.piece.type)).toEqual(["small", "large", "small"]);
  });

  it("returns each piece once for size 1", () => {
    expect(getAdjacentPieces(FULL_BOARD, "A", 1)).toHaveLength(16);
  });

  it.each([0, 5])("returns nothing for size %i on a 4x4 board", (size) => {
    expect(getAdjacentPieces(FULL_BOARD, "A", size)).toEqual([]);
  });
});
