// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  LIFTED,
  comesOff,
  goneFrom,
  peelAt,
  peeled,
  pulledTo,
} from '../../src/domain/peel';
import type { Spot } from '../../src/domain/peel';

const corner = { x: 180, y: 264 };

/** Where the sheet's corner is seen, laid back over the roll. */
const cornerShown = (moved: Spot) => {
  const { x, y, fold, roll } = peelAt(corner, moved);
  const along = corner.x * x + corner.y * y;
  const shown = 2 * fold + Math.PI * roll - along;
  return {
    x: corner.x + x * (shown - along),
    y: corner.y + y * (shown - along),
  };
};

test('the corner stays under the finger, however far it is pulled', () => {
  for (const moved of [
    { x: -70, y: -30 },
    { x: -120, y: -200 },
    { x: -400, y: -90 },
  ]) {
    const seen = cornerShown(moved);
    expect(seen.x).toBeCloseTo(corner.x + moved.x, 6);
    expect(seen.y).toBeCloseTo(corner.y + moved.y, 6);
  }
});

test('nothing is rolled before the corner moves', () => {
  const { x, y, fold } = peelAt(corner, { x: 0, y: 0 });
  for (const p of [corner, { x: 0, y: 264 }, { x: 180, y: 0 }])
    expect(p.x * x + p.y * y).toBeLessThan(fold);
});

test('the roll starts tight and never grows past its size', () => {
  const rolls = [4, 20, 60, 300].map(
    d => peelAt(corner, { x: -d, y: -d }).roll,
  );
  expect(rolls[0]).toBeLessThan(rolls[1]!);
  expect(rolls[2]).toBe(rolls[3]);
});

test('a finger never pulls the corner out past its own place', () => {
  expect(pulledTo({ x: 0, y: 0 })).toEqual(LIFTED);
  const out = pulledTo({ x: 500, y: 500 });
  expect(out.x).toBeLessThan(0);
  expect(out.y).toBeLessThan(0);
});

test('let go early it lies down again; far across, or flicked, it comes off', () => {
  const still = { x: 0, y: 0 };
  expect(comesOff(corner, { x: -60, y: -60 }, still)).toBe(false);
  expect(comesOff(corner, { x: -130, y: -120 }, still)).toBe(true);
  expect(comesOff(corner, { x: -60, y: -60 }, { x: -900, y: -700 })).toBe(true);
  // Flicked back towards its place, or barely touched, it stays.
  expect(comesOff(corner, { x: -60, y: -60 }, { x: 900, y: 700 })).toBe(false);
  expect(comesOff(corner, { x: -20, y: -20 }, { x: -900, y: -700 })).toBe(
    false,
  );
});

test('gone, no part of the sheet is left on the screen', () => {
  const screen = { x: 390, y: 844 };
  for (const moved of [
    { x: -100, y: -100 },
    { x: -200, y: -5 },
    { x: -5, y: -200 },
  ]) {
    const to = goneFrom(corner, moved, screen);
    const { x, y, fold, roll } = peelAt(corner, to);
    for (const p of [
      { x: 0, y: 0 },
      { x: 180, y: 0 },
      { x: 0, y: 264 },
      corner,
    ]) {
      const along = p.x * x + p.y * y;
      const shown = 2 * fold + Math.PI * roll - along;
      const at = { x: p.x + x * (shown - along), y: p.y + y * (shown - along) };
      // The cover sits in the middle of the screen.
      const off =
        at.x < -(screen.x - corner.x) / 2 || at.y < -(screen.y - corner.y) / 2;
      expect(off).toBe(true);
    }
  }
});

test('how far across it is goes from 0 to 1', () => {
  expect(peeled(corner, { x: 0, y: 0 })).toBe(0);
  expect(peeled(corner, { x: -180, y: -264 })).toBe(1);
  expect(peeled(corner, { x: -1800, y: -2640 })).toBe(1);
});
