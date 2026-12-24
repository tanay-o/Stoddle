// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  facingOf,
  folded,
  lit,
  onCanvas,
  placed,
  pointAt,
  within,
} from '../../src/domain/solids';

const close = (a: readonly number[], b: readonly number[]) =>
  a.forEach((n, i) => expect(n).toBeCloseTo(b[i], 6));

test('a thing inside another follows it', () => {
  const pouch = placed(10, 20, 5, -0.3, 0.6, 0.1, 1.5);
  const snap = placed(3, -8, 2, 0.4, -0.2, 0.7, 0.5);
  close(
    pointAt(within(pouch, snap), 4, 5, 6),
    pointAt(pouch, ...(pointAt(snap, 4, 5, 6) as [number, number, number])),
  );
});

test('turning keeps lengths, and the scale multiplies them', () => {
  const [x, y, z] = pointAt(placed(0, 0, 0, 0.5, 0.9, 1.3, 2), 3, 0, 4);
  expect(Math.hypot(x, y, z)).toBeCloseTo(10, 6);
});

test('nearer things are larger on the canvas', () => {
  expect(onCanvas([100, 0, 50]).x).toBeGreaterThan(100);
  expect(onCanvas([100, 0, -50]).x).toBeLessThan(100);
});

test('a thing always faces the reader, even seen from behind', () => {
  expect(facingOf(placed(0, 0, 0, 0, 0.4))[2]).toBeGreaterThan(0);
  expect(facingOf(placed(0, 0, 0, 0, Math.PI - 0.4))[2]).toBeGreaterThan(0);
});

test('a flap stands up, lies down in front, and never changes length', () => {
  expect(folded(60, 0, 15)).toEqual({ up: 60, out: 0 });
  const down = folded(60, Math.PI, 15);
  expect(down.up).toBeCloseTo(-45, 6);
  expect(down.out).toBeGreaterThan(0);
  for (const angle of [0.2, 1.1, 2.4, Math.PI]) {
    let long = 0;
    for (let s = 0; s < 60; s += 0.1) {
      const a = folded(s, angle, 15);
      const b = folded(s + 0.1, angle, 15);
      long += Math.hypot(b.up - a.up, b.out - a.out);
    }
    expect(long).toBeCloseTo(60, 1);
  }
});

test('a sheet facing the lamp is lighter than one turned away', () => {
  const grid = { cols: 1, rows: 1 };
  const corners = [
    [0, 0],
    [0, 10],
    [10, 0],
    [10, 10],
  ];
  const light = (turn: number) =>
    lit(
      corners.flatMap(([x, y]) => pointAt(placed(0, 0, 0, 0, turn), x, y, 0)),
      grid,
    );
  expect(light(-0.5)[0]).toBeGreaterThan(light(0.9)[0]);
  expect(light(0)).toHaveLength(4);
});
