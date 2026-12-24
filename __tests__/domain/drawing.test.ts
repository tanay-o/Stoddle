// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  MOST_STROKES,
  readDrawing,
  rubbedOut,
  strokePath,
  thinned,
  withStroke,
} from '../../src/domain/drawing';
import type { Stroke } from '../../src/domain/drawing';

const pen = (...points: number[]): Stroke => ({
  tool: 'pen',
  colour: 'blue',
  points,
});

test('a straight line keeps its two ends, a corner keeps its corner', () => {
  const line = Array.from({ length: 50 }, (_, i) => [i, i * 2]).flat();
  expect(thinned(line)).toEqual([0, 0, 49, 98]);
  expect(thinned([0, 0, 5, 0, 10, 0, 10, 5, 10, 10])).toEqual([
    0, 0, 10, 0, 10, 10,
  ]);
});

test('a curve stays within a hair of what was drawn, with far fewer points', () => {
  const drawn = Array.from({ length: 200 }, (_, i) => [
    80 + 40 * Math.cos(i / 32),
    80 + 40 * Math.sin(i / 32),
  ]).flat();
  const thin = thinned(drawn);
  expect(thin.length).toBeLessThan(drawn.length / 4);
  for (let p = 0; p < thin.length; p += 2)
    expect(Math.hypot(thin[p] - 80, thin[p + 1] - 80)).toBeCloseTo(40, 0);
});

test('the eraser takes the strokes it crosses, between their points too', () => {
  const far = pen(0, 100, 100, 100);
  const crossed = pen(0, 0, 100, 0);
  expect(rubbedOut([crossed, far], [50, 3])).toEqual([far]);
  expect(rubbedOut([crossed, far], [50, 50])).toEqual([crossed, far]);
  expect(rubbedOut([pen(10, 10)], [12, 12])).toEqual([]);
});

test('a page that is full takes no more', () => {
  const full = Array.from({ length: MOST_STROKES }, () => pen(1, 1));
  expect(withStroke(full, { tool: 'pen', colour: 'red' }, [2, 2])).toBeNull();
  expect(
    withStroke([], { tool: 'highlighter', colour: 'pink' }, [2, 2, 3, 3]),
  ).toEqual([{ tool: 'highlighter', colour: 'pink', points: [2, 2, 3, 3] }]);
});

test('a line is smooth, and a tap makes a dot', () => {
  expect(strokePath([1, 2])).toBe('M1 2l0.1 0');
  expect(strokePath([0, 0, 10, 0, 20, 10])).toBe('M0 0Q10 0 15 5L20 10');
  expect(strokePath([])).toBe('');
});

test('a saved drawing comes back; what is broken or unknown is left out', () => {
  const good = [pen(1, 2, 3, 4)];
  expect(readDrawing(JSON.stringify(good))).toEqual(good);
  expect(
    readDrawing([
      ...good,
      { tool: 'crayon', colour: 'blue', points: [1, 1] },
      { tool: 'pen', colour: 'yellow', points: [1, 1] },
      { tool: 'pen', colour: 'blue', points: [1] },
      { tool: 'pen', colour: 'blue', points: [1, null] },
      null,
    ]),
  ).toEqual(good);
  expect(readDrawing('{broken')).toEqual([]);
  expect(readDrawing(undefined)).toEqual([]);
  expect(readDrawing([pen(-900, 9000)])[0]!.points).toEqual([-6, 264]);
});
