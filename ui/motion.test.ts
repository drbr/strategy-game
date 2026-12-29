import { describe, expect, it } from 'vitest';
import {
  Point,
  getArc,
  getArcPoints,
  getOffBoardCoordinate,
  getPlayMs,
  getGraduateMs,
  getSquareCenter,
} from './motion';

/** A 6x6 board with squares of 10 pixels, from (100, 100) to (160, 160) */
const SQUARES = { left: 100, top: 100, width: 60, height: 60 } as DOMRect;

describe('travel times', () => {
  it.each([getPlayMs, getGraduateMs])('$name is proportional to the distance', (getMs) => {
    const from = { x: 0, y: 0 };
    const near = getMs(from, { x: 30, y: 0 }, 10);
    expect(getMs(from, { x: 0, y: 90 }, 10)).toBeCloseTo(3 * near);
  });
});

describe('getArc', () => {
  const holding = { x: 110, y: 180 };
  const boardCenter = { x: 130, y: 130 };
  const getDistance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

  it.each([
    { edge: 'top', x: 2, y: 0, dx: 0, dy: -1 },
    { edge: 'right', x: 5, y: 1, dx: 1, dy: 0 },
    { edge: 'bottom', x: 4, y: 5, dx: 0, dy: 1 },
    { edge: 'left', x: 0, y: 3, dx: -1, dy: 0 },
    { edge: 'corner', x: 5, y: 0, dx: 1, dy: -1 },
  ])('curves around the outside from the $edge to the holding', ({ x, y, dx, dy }) => {
    const from = getSquareCenter(SQUARES, 6, getOffBoardCoordinate({ x, y }, dx, dy));
    const arc = getArc(from, holding, SQUARES, 6);
    const points = getArcPoints(arc);

    // The whole board is 6.9 squares wide, including the border
    expect(arc.radius).toBeCloseTo(69);
    for (const point of points) expect(getDistance(point, arc.center)).toBeCloseTo(69);
    expect(getDistance(points[0]!, from)).toBeCloseTo(0);
    expect(getDistance(points.at(-1)!, holding)).toBeCloseTo(0);
    expect(Math.abs(arc.turn)).toBeLessThan(Math.PI);

    // The other possible center is a reflection across the line between the points
    const otherCenter = {
      x: from.x + holding.x - arc.center.x,
      y: from.y + holding.y - arc.center.y,
    };
    expect(getDistance(arc.center, boardCenter)).toBeLessThan(
      getDistance(otherCenter, boardCenter),
    );
  });
});
