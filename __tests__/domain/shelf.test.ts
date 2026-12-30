// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  settleIndex,
  SHELF_REACH,
  centredIndex,
  coverPose,
  shelfFocus,
  startIndex,
  placeOf,
  settlePlace,
  shelfMiddles,
  valueAt,
} from '../../src/domain/shelf';

const curve = { lift: 10, tilt: 6, shrink: 0.05 };
const focus = { grow: 0.2, spread: 12 };

describe('the Reading-now shelf', () => {
  it('stands the middle cover straight and full size', () => {
    expect(coverPose(0, curve)).toEqual({
      translateX: 0,
      translateY: 0,
      rotateDeg: 0,
      scale: 1,
    });
  });

  it('bends the covers on each side down and away, the same both ways', () => {
    const right = coverPose(1, curve);
    const left = coverPose(-1, curve);
    expect(right).toEqual({
      translateX: 0,
      translateY: 10,
      rotateDeg: 6,
      scale: 0.95,
    });
    expect(left).toEqual({
      translateX: 0,
      translateY: 10,
      rotateDeg: -6,
      scale: 0.95,
    });
    // A gentle arc: the drop grows with the square of the distance.
    expect(coverPose(2, curve).translateY).toBe(40);
  });

  it('stops bending past its reach, so far covers don’t fall off the page', () => {
    expect(coverPose(5, curve)).toEqual(coverPose(SHELF_REACH, curve));
    expect(coverPose(-9, curve)).toEqual(coverPose(-SHELF_REACH, curve));
  });

  it('is a straight row with Reduce Motion on', () => {
    expect(coverPose(1.5, curve, true)).toEqual({
      translateX: 0,
      translateY: 0,
      rotateDeg: 0,
      scale: 1,
    });
    expect(coverPose(1.5, curve, true, focus)).toEqual(
      coverPose(1.5, curve, true),
    );
  });

  it('makes the middle cover bigger with focus, and stands its neighbours back', () => {
    const middle = coverPose(0, curve, false, focus);
    expect(middle.scale).toBeCloseTo(1.2);
    expect(middle.translateX).toBe(0);
    expect(coverPose(1, curve, false, focus)).toEqual({
      ...coverPose(1, curve),
      translateX: 12,
    });
    expect(coverPose(-1, curve, false, focus).translateX).toBe(-12);
    // Covers further out move by the same amount, so the gaps between them stay even.
    expect(coverPose(2, curve, false, focus).translateX).toBe(12);
    expect(coverPose(2, curve, false, focus).scale).toBe(
      coverPose(2, curve).scale,
    );
  });

  it('grows and pushes in step with the scroll, with no jump as a cover lands', () => {
    const half = coverPose(0.5, curve, false, focus);
    expect(half.scale).toBeGreaterThan(coverPose(1, curve).scale);
    expect(half.scale).toBeLessThan(1.2);
    expect(half.translateX).toBeCloseTo(6);
    const nearly = coverPose(0.001, curve, false, focus);
    expect(nearly.scale).toBeCloseTo(1.2, 2);
    expect(nearly.translateX).toBeCloseTo(0, 1);
  });

  it('finds the cover in the middle', () => {
    expect(centredIndex(0, 86, 4)).toBe(0);
    expect(centredIndex(130, 86, 4)).toBe(2);
    expect(centredIndex(-40, 86, 4)).toBe(0);
    expect(centredIndex(10_000, 86, 4)).toBe(3);
    expect(centredIndex(50, 86, 0)).toBe(0);
    expect(centredIndex(258, 86, 4)).toBe(3);
  });
});

describe("where a pile's shelf starts", () => {
  it('starts on the middle book, so a short pile sits centred', () => {
    expect(startIndex(0)).toBe(0);
    expect(startIndex(1)).toBe(0);
    expect(startIndex(2)).toBe(0);
    expect(startIndex(3)).toBe(1);
    expect(startIndex(5)).toBe(2);
    expect(startIndex(10)).toBe(4);
  });
});

describe('settleIndex: where a fling comes to rest', () => {
  const step = 90;
  test('a still release settles on the nearest cover', () => {
    expect(settleIndex(130, 0, 5, step)).toBe(1);
    expect(settleIndex(140, 0, 5, step)).toBe(2);
  });
  test('a fast fling carries on past the nearest cover, held to the shelf', () => {
    expect(settleIndex(90, 1500, 5, step)).toBeGreaterThan(2);
    expect(settleIndex(90, 99999, 5, step)).toBe(4);
    expect(settleIndex(90, -99999, 5, step)).toBe(0);
  });
  test('it starts from where the shelf is now, even mid-flight', () => {
    // Interrupted between covers 2 and 3: from there, not from where the last move began.
    expect(settleIndex(250, 0, 5, step)).toBe(3);
  });
});

describe('shelfFocus', () => {
  it('is whole at rest and gone a quarter of the way to the next book', () => {
    expect(shelfFocus(200, 100)).toBe(1);
    expect(shelfFocus(225, 100)).toBe(0);
    expect(shelfFocus(250, 100)).toBe(0);
    expect(shelfFocus(275, 100)).toBe(0);
  });

  it('dims little for a small nudge', () => {
    expect(shelfFocus(205, 100)).toBeCloseTo(0.96);
    expect(shelfFocus(195, 100)).toBeCloseTo(0.96);
  });

  it('is gone with the Add a book slot after the books in the middle', () => {
    // Two books, then the slot at index 2.
    expect(shelfFocus(100, 100, 2)).toBe(1);
    expect(shelfFocus(200, 100, 2)).toBe(0);
    expect(shelfFocus(195, 100, 2)).toBe(0);
    // No books at all: only the slot.
    expect(shelfFocus(0, 100, 0)).toBe(0);
  });
});

describe('a shelf of books of their own widths', () => {
  const middles = shelfMiddles([60, 100, 80], 18);
  it('leaves the same gap between every two', () => {
    expect(middles).toEqual([0, 98, 206]);
    expect(shelfMiddles([], 18)).toEqual([]);
    expect(shelfMiddles([70], 18)).toEqual([0]);
  });
  it('finds what lies part of the way between two books, and back', () => {
    expect(valueAt(middles, 1)).toBe(98);
    expect(valueAt(middles, 1.5)).toBe(152);
    for (const at of [0, 0.25, 1, 1.5, 2])
      expect(placeOf(middles, valueAt(middles, at))).toBeCloseTo(at);
  });
  it('is held between the first book and the last', () => {
    expect(valueAt(middles, -3)).toBe(0);
    expect(valueAt(middles, 9)).toBe(206);
    expect(placeOf(middles, -40)).toBe(0);
    expect(placeOf(middles, 999)).toBe(2);
    expect(valueAt([], 1)).toBe(0);
    expect(placeOf([0], 50)).toBe(0);
    expect(valueAt([5], 0)).toBe(5);
  });
  it('comes to rest on a book, carried on by a fling', () => {
    // The middle of the gap is where the nearer book changes, not half the usual step.
    expect(settlePlace(middles, 0.49, 0)).toBe(0);
    expect(settlePlace(middles, 0.51, 0)).toBe(1);
    expect(settlePlace(middles, 0, 900)).toBe(2);
    expect(settlePlace(middles, 2, -99999)).toBe(0);
  });
});
