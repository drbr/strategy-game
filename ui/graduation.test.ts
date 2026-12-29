import { describe, expect, test } from 'vitest';
import { Coordinate, DecisionState } from '../GameModel';
import { GraduationChoice, SINGLE_PIECE_RADIUS, getChoiceAt } from './graduation';

const at = (x: number, y: number): Coordinate => ({ x, y });
const row = [at(0, 2), at(1, 2), at(2, 2)];
const column = [at(2, 2), at(2, 3), at(2, 4)];
const diagonal = [at(0, 1), at(1, 2), at(2, 3)];
const edge = SINGLE_PIECE_RADIUS + 0.05;

function choose(
  lines: Coordinate[][],
  location: Coordinate,
  offset: Coordinate | null,
  { single = false, current = null as GraduationChoice | null } = {},
) {
  const candidates: DecisionState['candidates'] = lines.map((pieces) => ({ pieces }));
  if (single) candidates.push('singlePiece');
  return getChoiceAt(candidates, { location, offset }, current);
}
const line = (pieces: Coordinate[]) => ({ type: 'line', pieces });
const single = (location: Coordinate) => ({ type: 'singlePiece', location });

describe('getChoiceAt', () => {
  test('is the whole line for every piece in it, anywhere on the square', () => {
    for (const piece of row) {
      for (const offset of [at(0, 0), at(-0.5, -0.5), at(0.5, 0.5)]) {
        expect(choose([row], piece, offset)).toEqual(line(row));
      }
    }
  });

  test('is nothing for a piece that is not a choice', () => {
    expect(choose([row], at(5, 5), at(0, 0))).toBeNull();
    expect(choose([row], at(5, 5), null)).toBeNull();
  });

  test('divides the square where lines meet at their ends', () => {
    expect(choose([row, column], at(2, 2), at(-0.4, 0.1))).toEqual(line(row));
    expect(choose([row, column], at(2, 2), at(-0.1, 0.4))).toEqual(line(column));
    expect(choose([row, column], at(2, 2), at(0.1, -0.4))).toEqual(line(row));
    expect(choose([row, column], at(2, 2), at(0.4, -0.1))).toEqual(line(column));
  });

  test('divides the square where lines cross', () => {
    for (const side of [-1, 1]) {
      expect(choose([row, diagonal], at(1, 2), at(0.4 * side, 0))).toEqual(line(row));
      expect(choose([row, diagonal], at(1, 2), at(0.4 * side, 0.4 * side))).toEqual(line(diagonal));
    }
  });

  test('divides lines that overlap in the same direction by their middles', () => {
    for (const toLocation of [(i: number) => at(i, 2), (i: number) => at(i, i)]) {
      const pieces = [0, 1, 2, 3, 4].map(toLocation);
      const lines = [0, 1, 2].map((i) => pieces.slice(i, i + 3));
      const chosen = (count: number, i: number) => {
        const results = [at(0, 0), at(0.4, 0.1), at(-0.4, 0.1)].map((offset) =>
          choose(lines.slice(0, count), pieces[i]!, offset),
        );
        expect(results[1]).toEqual(results[0]);
        expect(results[2]).toEqual(results[0]);
        return results[0];
      };
      expect([0, 1, 2, 3].map((i) => chosen(2, i))).toEqual([0, 0, 1, 1].map((i) => line(lines[i]!)));
      expect([0, 1, 2, 3, 4].map((i) => chosen(3, i))).toEqual(
        [0, 0, 1, 2, 2].map((i) => line(lines[i]!)),
      );
    }
  });

  test('is a single piece in the middle, and the line around it', () => {
    expect(choose([row], at(1, 2), at(0.1, 0), { single: true })).toEqual(single(at(1, 2)));
    expect(choose([row], at(1, 2), at(edge, 0), { single: true })).toEqual(line(row));
    expect(choose([row], at(1, 2), at(0, edge), { single: true })).toEqual(line(row));
  });

  test('is a single piece on the whole square, if there is no line', () => {
    expect(choose([row], at(5, 5), at(0.5, 0.5), { single: true })).toEqual(single(at(5, 5)));
  });

  test('goes through every choice for a piece, wherever it gets clicked', () => {
    for (const offset of [null, at(0, 0), at(-0.4, 0)]) {
      let current: GraduationChoice | null = { type: 'line', pieces: row };
      const choices = [0, 1, 2].map(
        () => (current = choose([row, column], at(2, 2), offset, { single: true, current })),
      );
      expect(choices).toEqual([line(column), single(at(2, 2)), line(row)]);
    }
  });

  test('stays the same for a piece with only one choice', () => {
    const current: GraduationChoice = { type: 'line', pieces: row };
    expect(choose([row, column], at(0, 2), at(0, 0), { current })).toEqual(line(row));
  });

  test('goes by position for a piece that is not in the current choice', () => {
    const current: GraduationChoice = { type: 'singlePiece', location: at(0, 2) };
    expect(choose([row, column], at(2, 2), at(0, 0.4), { single: true, current })).toEqual(
      line(column),
    );
  });

  test('starts with the first choice when using the keyboard', () => {
    expect(choose([row, column], at(2, 2), null, { single: true })).toEqual(line(row));
  });
});
