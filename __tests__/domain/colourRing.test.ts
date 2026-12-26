// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  angleOf,
  nearestPlace,
  ringAngle,
  shortWay,
} from '../../src/domain/colourRing';

const TURN = 2 * Math.PI;

test('angles go from the top, clockwise', () => {
  expect(angleOf(0, -10)).toBeCloseTo(0);
  expect(angleOf(10, 0)).toBeCloseTo(TURN / 4);
  expect(angleOf(0, 10)).toBeCloseTo(TURN / 2);
  expect(angleOf(-10, 0)).toBeCloseTo((TURN * 3) / 4);
  expect(ringAngle(2, 8)).toBeCloseTo(TURN / 4);
});

test('the nearest place, also just before the top and after whole turns', () => {
  for (let i = 0; i < 8; i++) {
    expect(nearestPlace(ringAngle(i, 8) + 0.3, 8)).toBe(i);
    expect(nearestPlace(ringAngle(i, 8) - 0.3 + TURN, 8)).toBe(i);
    expect(nearestPlace(ringAngle(i, 8) - 3 * TURN, 8)).toBe(i);
  }
  expect(nearestPlace(TURN - 0.1, 8)).toBe(0);
});

test('the handle goes the short way, over the top too', () => {
  expect(shortWay(ringAngle(7, 8), 0)).toBeCloseTo(TURN);
  expect(shortWay(0.1, ringAngle(7, 8))).toBeCloseTo(ringAngle(7, 8) - TURN);
  expect(shortWay(1, 2)).toBe(2);
  for (const from of [-20, -1, 0, 3, 40])
    for (const to of [0, 1, 6])
      expect(Math.abs(shortWay(from, to) - from)).toBeLessThanOrEqual(
        TURN / 2 + 1e-9,
      );
});
