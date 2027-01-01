// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  bookShape,
  coverShape,
  fitBox,
  realBox,
} from '../../src/domain/bookBox';
import type { PrintedSize } from '../../src/domain/editionFacts';

const cm = (height: number, width: number | null = null): PrintedSize => ({
  height,
  width,
  thickness: null,
});
const TITLE = { width: 72, height: 104 };
const LIST = { width: 56, height: 84 };
const real = (printed: PrintedSize | null, picture: number | null) =>
  realBox(TITLE, coverShape(printed, picture));

describe('real size', () => {
  test('an ordinary paperback is as tall as every book was', () => {
    expect(real(cm(19.8, 12.9), 0.65)).toEqual({ width: 68, height: 104 });
  });
  test('a pocket book is smaller and a large one larger, by half as much', () => {
    // 17.5 cm is 12% less than 19.8.
    expect(real(cm(17.5, 10.6), 0.589).height).toBe(98);
    expect(real(cm(22.6, 15), 0.646).height).toBe(111);
  });
  test('the smallest and the largest have a limit', () => {
    expect(real(cm(5, 4), 0.8).height).toBe(94);
    expect(real(cm(45, 30), 0.67).height).toBe(122);
  });
  test('with no size, a book is a paperback’s height in its picture’s shape', () => {
    expect(real(null, 0.558)).toEqual({ width: 58, height: 104 });
    expect(real(null, 1)).toEqual({ width: 104, height: 104 });
  });
  test('with no size and no picture it is as it was', () => {
    expect(real(null, null)).toEqual(TITLE);
  });
  test('a height alone takes the picture’s shape', () => {
    expect(coverShape(cm(29), 0.733).wide).toBe(0.733);
    expect(coverShape(cm(29), null).wide).toBeNull();
  });
  test('a size that doesn’t match the picture doesn’t cut it', () => {
    expect(coverShape(cm(20, 13), 0.667).wide).toBe(0.65);
    expect(coverShape(cm(20, 19), 0.667).wide).toBe(0.667);
  });
  test('a landscape book’s longest side is its width', () => {
    const shape = coverShape(cm(29.7, 21), 1.45);
    expect(shape.wide).toBeCloseTo(29.7 / 21);
    expect(shape.tall).toBeCloseTo(1 + (21 / 19.8 - 1) / 2);
  });
  test('a very broad one is drawn lower, never past its room', () => {
    expect(real(null, 1.488)).toEqual({ width: 130, height: 87 });
    expect(realBox(TITLE, coverShape(null, 1), 80)).toEqual({
      width: 80,
      height: 80,
    });
  });
  test('a picture that can’t be a front cover is left to be cut', () => {
    expect(real(null, 4)).toEqual(TITLE);
    expect(real(null, 0.1)).toEqual(TITLE);
    expect(real(null, Number.NaN)).toEqual(TITLE);
  });
});

describe('in lists', () => {
  const fit = (picture: number | null, printed: PrintedSize | null = null) =>
    fitBox(LIST, coverShape(printed, picture));
  test('a cover is whole inside its room, whatever its size', () => {
    expect(fit(0.5)).toEqual({ width: 42, height: 84 });
    expect(fit(1)).toEqual({ width: 56, height: 56 });
    expect(fit(0.6, cm(40, 24))).toEqual(fit(0.6, cm(15, 9)));
  });
  test('with no picture it fills it', () => {
    expect(fit(null)).toEqual(LIST);
  });
});

describe('the 3D book', () => {
  test('has its flat cover’s shape, and the printed thickness', () => {
    const size = { height: 17.5, width: 10.6, thickness: 2.9 };
    const shape = bookShape(size, 0.589);
    expect(shape.wide).toBe(coverShape(size, 0.589).wide);
    expect(shape.thick).toBeCloseTo(2.9 / 17.5);
    expect(bookShape(null, 1.1)).toEqual({ wide: 1.1, thick: 0 });
  });
  test('keeps the usual one where neither is known', () => {
    expect(bookShape(null, null)).toEqual({ wide: 0, thick: 0 });
  });
  test('a thickness no book has is left out', () => {
    expect(
      bookShape({ height: 20, width: 15, thickness: 12 }, null).thick,
    ).toBe(0);
  });
});
