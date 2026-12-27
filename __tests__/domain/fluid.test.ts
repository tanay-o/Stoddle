// SPDX-License-Identifier: AGPL-3.0-or-later
import { WAIST, neck } from '../../src/domain/fluid';

const A = 32;
const B = 35;
const REST = 116;

test('one drop inside the other has no neck', () => {
  expect(neck(A, B, 0, REST)).toBeNull();
  expect(neck(A, 14, 15, REST)).toBeNull();
});

test('it thins smoothly as they part, down to its waist at rest', () => {
  let before = Infinity;
  for (let apart = 10; apart <= REST; apart += 1) {
    const waist = neck(A, B, apart, REST)!.waist.out;
    // No jump from one frame's place to the next, and never noticeably thicker.
    expect(waist).toBeLessThan(before + 0.05);
    if (before !== Infinity) expect(before - waist).toBeLessThan(0.5);
    before = waist;
  }
  expect(before).toBeCloseTo(WAIST);
});

test('it leaves each drop on its edge, along its curve', () => {
  const n = neck(A, B, REST, REST)!;
  expect(Math.hypot(n.from.at, n.from.out)).toBeCloseTo(A);
  expect(Math.hypot(REST - n.to.at, n.to.out)).toBeCloseTo(B);
  // A handle at right angles to the drop's radius leaves no corner.
  const along =
    n.from.at * (n.fromHandle.at - n.from.at) +
    n.from.out * (n.fromHandle.out - n.from.out);
  expect(along).toBeCloseTo(0);
  expect(n.from.at).toBeLessThan(n.waist.at - n.level);
  expect(n.waist.at + n.level).toBeLessThan(n.to.at);
});

test('however far a spring pulls it, it never breaks', () => {
  for (const pull of [-1, 0, 1, 2])
    expect(neck(A, B, REST * 1.15, REST, pull)!.waist.out).toBeGreaterThan(0);
});
