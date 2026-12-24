// SPDX-License-Identifier: AGPL-3.0-or-later
/** Placing the corners by hand (1.2, F27): what a finger takes hold of, and how far it moves it. */
import {
  CLOSE_UP,
  cornerStage,
  dragCorner,
  grabAt,
  handlesOf,
} from '../../src/domain/cornerStage';

const quad = [0.2, 0.1, 0.8, 0.1, 0.8, 0.9, 0.2, 0.9];
// A 3:4 photo on a stage 340 wide.
const stage = cornerStage(340, 520, 1500, 2000);

test('the photo keeps its shape above four squares in a row', () => {
  const { photo, squares } = stage;
  expect(photo.width / photo.height).toBeCloseTo(0.75);
  expect(squares).toHaveLength(4);
  expect(squares[3].x + squares[3].size).toBeCloseTo(340);
  expect(photo.y + photo.height).toBeLessThanOrEqual(squares[0].y);
  expect(squares[0].y + squares[0].size).toBeCloseTo(520);
});

test('a short stage still has its squares, and a smaller photo', () => {
  const short = cornerStage(340, 260, 1500, 2000);
  expect(short.squares[0].size).toBe(stage.squares[0].size);
  expect(short.photo.height).toBeLessThan(stage.photo.height);
});

test('handles sit outside their corners, on the stage, and apart on a thin spine', () => {
  const handles = handlesOf(quad, stage);
  const corner = stage.photo.x + quad[0] * stage.photo.width;
  expect(handles[0].x).toBeLessThan(corner);
  const thin = handlesOf([0.49, 0, 0.51, 0, 0.51, 1, 0.49, 1], stage);
  expect(thin[1].x - thin[0].x).toBeGreaterThan(30);
  for (const { x, y } of thin) {
    expect(x).toBeGreaterThan(0);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(stage.squares[0].y);
  }
});

test('a finger takes the nearest handle, a square, or nothing', () => {
  const [, , third] = handlesOf(quad, stage);
  expect(grabAt(third.x + 8, third.y - 6, quad, stage)).toEqual({
    corner: 2,
    square: false,
  });
  const { x, y, size } = stage.squares[1];
  expect(grabAt(x + size / 2, y + size / 2, quad, stage)).toEqual({
    corner: 1,
    square: true,
  });
  expect(
    grabAt(stage.photo.x + stage.photo.width / 2, 200, quad, stage),
  ).toBeNull();
});

test('a handle moves its corner with the finger; a square moves the picture under the cross, slowly', () => {
  const handle = dragCorner(quad, { corner: 0, square: false }, 10, 5, stage);
  expect((handle[0] - quad[0]) * stage.photo.width).toBeCloseTo(10);
  expect((handle[1] - quad[1]) * stage.photo.height).toBeCloseTo(5);
  const square = dragCorner(quad, { corner: 0, square: true }, 10, 0, stage);
  expect((square[0] - quad[0]) * stage.photo.width).toBeCloseTo(-10 / CLOSE_UP);
  expect(square.slice(2)).toEqual(quad.slice(2));
});
