// SPDX-License-Identifier: AGPL-3.0-or-later
import { TILT, driftBaseline, leanFrom } from '../../src/domain/tilt';

const deg = (d: number) => (d * Math.PI) / 180;

test('held still at any angle, the cover lies flat', () => {
  const held = { pitch: deg(45), roll: deg(-10) };
  expect(leanFrom(held, held, 0, 0)).toEqual({ x: 0, y: 0 });
});

test('turning the phone leans the cover the same way, up to the most it leans', () => {
  const base = { pitch: deg(40), roll: 0 };
  const lean = leanFrom({ pitch: deg(46), roll: deg(3) }, base, 0, 0);
  expect(lean.x).toBeGreaterThan(0);
  expect(lean.y).toBeGreaterThan(0);
  const far = leanFrom({ pitch: deg(120), roll: deg(90) }, base, 0, 0);
  expect(far).toEqual({ x: TILT.maxDeg, y: TILT.maxDeg });
});

test('a finger adds to the lean', () => {
  const base = { pitch: 0, roll: 0 };
  expect(leanFrom(base, base, 60, 0).x).toBeGreaterThan(0);
  expect(leanFrom(base, base, 0, 60).y).toBeLessThan(0);
});

test('the resting angle follows a new way of holding the phone, slowly', () => {
  const base = { pitch: 0, roll: 0 };
  const now = { pitch: deg(20), roll: deg(-20) };
  const next = driftBaseline(base, now);
  expect(next.pitch).toBeGreaterThan(0);
  expect(next.pitch).toBeLessThan(now.pitch / 10);
  let b = base;
  for (let i = 0; i < 400; i++) b = driftBaseline(b, now);
  expect(b.pitch).toBeCloseTo(now.pitch, 2);
  expect(b.roll).toBeCloseTo(now.roll, 2);
});
