// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  backTarget,
  fitCover,
  flightPose,
  relativeTo,
  screenFill,
} from '../../src/domain/coverFlight';

const shelf = { x: 159, y: 200, width: 72, height: 104 };
const large = { x: 105, y: 160, width: 180, height: 264 };

test('the cover starts exactly over the shelf cover and lands in place', () => {
  const start = flightPose(shelf, large, 0);
  expect(start.scale).toBeCloseTo(0.4);
  // Its centre sits over the shelf cover's centre.
  expect(large.x + large.width / 2 + start.translateX).toBe(shelf.x + 36);
  expect(large.y + large.height / 2 + start.translateY).toBe(shelf.y + 52);
  expect(flightPose(shelf, large, 1)).toEqual({
    translateX: 0,
    translateY: 0,
    scale: 1,
  });
});

test('halfway is halfway, and progress is held to 0..1', () => {
  const half = flightPose(shelf, large, 0.5);
  expect(half.scale).toBeCloseTo(0.7);
  expect(flightPose(shelf, large, 2)).toEqual(flightPose(shelf, large, 1));
});

test('with nowhere to come from, it grows a little in place', () => {
  expect(flightPose(null, large, 0)).toEqual({
    translateX: 0,
    translateY: 0,
    scale: 0.85,
  });
  expect(flightPose(null, large, 1).scale).toBe(1);
});

test('window rects are made relative to the screen', () => {
  expect(relativeTo(shelf, { x: 0, y: 47 })).toEqual({ ...shelf, y: 153 });
});

describe('the launch cover', () => {
  const screen = { width: 390, height: 844 };
  const aspect = 180 / 264;

  it('fills the screen in its own shape, centred', () => {
    const fill = screenFill(screen, aspect);
    expect(fill.width).toBe(390);
    expect(fill.height).toBeCloseTo(390 / aspect);
    expect(fill.x).toBe(0);
    expect(fill.y).toBeCloseTo((844 - 390 / aspect) / 2);
    // A wide screen is limited by its height.
    const wide = screenFill({ width: 1000, height: 400 }, aspect);
    expect(wide.height).toBe(400);
    expect(wide.x).toBeCloseTo((1000 - 400 * aspect) / 2);
  });
});

describe('backTarget: where the cover goes on the way back', () => {
  const screen = { width: 390, height: 844 };
  test('to its shelf place, wherever that is now', () => {
    expect(backTarget(shelf, screen)).toEqual({ kind: 'fly', rect: shelf });
  });
  test('it fades in place when its book has no shelf place', () => {
    expect(backTarget(null, screen)).toEqual({ kind: 'fade' });
  });
  test('it fades when the shelf has moved its book off screen', () => {
    expect(backTarget({ ...shelf, x: 420 }, screen)).toEqual({ kind: 'fade' });
    expect(backTarget({ ...shelf, x: -80 }, screen)).toEqual({ kind: 'fade' });
    expect(backTarget({ ...shelf, width: 0 }, screen)).toEqual({
      kind: 'fade',
    });
  });
});

describe('fitCover: the cover on its own, as large as fits', () => {
  const aspect = 180 / 264;

  test('on a tall area the width fills, inside the margins, centred top to bottom', () => {
    const fit = fitCover({ width: 390, height: 700 }, aspect, 16);
    expect(fit.width).toBe(358);
    expect(fit.height).toBeCloseTo(358 / aspect);
    expect(fit.x).toBe(16);
    expect(fit.y).toBeCloseTo((700 - 358 / aspect) / 2);
  });

  test('on a short or wide area the height fills, centred side to side', () => {
    const fit = fitCover({ width: 800, height: 400 }, aspect, 20);
    expect(fit.height).toBe(360);
    expect(fit.width).toBeCloseTo(360 * aspect);
    expect(fit.y).toBe(20);
    expect(fit.x).toBeCloseTo((800 - 360 * aspect) / 2);
  });

  test('it keeps the cover’s shape', () => {
    const fit = fitCover({ width: 375, height: 520 }, aspect, 16);
    expect(fit.width / fit.height).toBeCloseTo(aspect);
  });

  test('an area smaller than its margins gives an empty rect, never a negative one', () => {
    const fit = fitCover({ width: 20, height: 20 }, aspect, 16);
    expect(fit.width).toBe(0);
    expect(fit.height).toBe(0);
  });
});

