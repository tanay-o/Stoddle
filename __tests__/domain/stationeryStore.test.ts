// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  NEAR,
  furthestFirst,
  packageSpot,
  stationerySpot,
  restsOn,
  spotTapped,
} from '../../src/domain/stationeryStore';

test('the package in front is in the middle, unfaded and nearest', () => {
  const [front, side] = [packageSpot(0, 0, 0, 0), packageSpot(1, 0, 0, 0)];
  expect(front).toMatchObject({ x: 0, faded: 0 });
  expect(side.x).toBeGreaterThan(front.x);
  expect(side.z).toBeLessThan(front.z);
});

test('opening one makes room for what is in it, and puts the other away', () => {
  for (const chosen of [0, 1]) {
    const open = packageSpot(chosen, chosen, 1, chosen);
    expect(open).toMatchObject({ x: 0, open: 1, out: 1 });
    expect(open.y).toBeGreaterThan(100);
    expect(packageSpot(1 - chosen, chosen, 1, chosen).scale).toBe(0);
  }
});

test('nothing jumps on the way: each step of opening is small', () => {
  for (const chosen of [0, 1])
    for (let s = 0; s < 1; s += 0.01) {
      const a = packageSpot(chosen, chosen, s, chosen);
      const b = packageSpot(chosen, chosen, s + 0.01, chosen);
      expect(Math.abs(b.y - a.y)).toBeLessThan(6);
      expect(Math.abs(b.open - a.open)).toBeLessThan(0.05);
      const c = stationerySpot(1, 1, s, 'note');
      const d = stationerySpot(1, 1, s + 0.01, 'note');
      expect(Math.abs(d.scale - c.scale)).toBeLessThan(0.1);
    }
});

test('what a package holds is hidden until it opens, and far ones always', () => {
  expect(stationerySpot(0, 0, 0, 'tab').scale).toBe(0);
  expect(stationerySpot(0, 0, 1, 'tab').scale).toBeGreaterThan(1);
  expect(stationerySpot(9, 9 - NEAR - 0.1, 1, 'strip').scale).toBe(0);
});

test('the furthest is drawn first', () => {
  expect(furthestFirst([{ z: 3 }, { z: -5 }, { z: 0 }])).toEqual([1, 2, 0]);
});

test('a flick goes further than a slow drag, and stops at the ends', () => {
  expect(restsOn(3.2, 0, 18)).toBe(3);
  expect(restsOn(3.2, 10, 18)).toBe(5);
  expect(restsOn(17, 40, 18)).toBe(17);
  expect(restsOn(0, -40, 18)).toBe(0);
});

test('a tap finds the one nearest the reader, or nothing', () => {
  const spots = [0, 1, 2].map(i => stationerySpot(i, 1, 1, 'note'));
  const size = { width: 100, height: 96 };
  expect(spotTapped(spots, size, 0, spots[1].y)).toBe(1);
  expect(spotTapped(spots, size, spots[2].x + 20, spots[2].y)).toBe(2);
  expect(spotTapped(spots, size, 0, 190)).toBe(-1);
});
