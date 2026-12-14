// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  CENTRE,
  DEFAULT_PLACE,
  coverRect,
  dragFocus,
  isDefaultPlace,
  placeFromValue,
  placeValue,
  withFocus,
} from '../../src/domain/paintingPlace';

const wide = { width: 2000, height: 1000 };
const band = { width: 400, height: 400 };

describe('coverRect', () => {
  test('covers the view with the focus in the middle', () => {
    expect(coverRect(band, wide, CENTRE)).toEqual({
      left: -200,
      top: 0,
      width: 800,
      height: 400,
    });
  });

  test('stops at the painting edge', () => {
    expect(coverRect(band, wide, { x: 0, y: 0.5 }).left).toBe(0);
    expect(coverRect(band, wide, { x: 1, y: 0.5 }).left).toBe(-400);
    expect(coverRect(band, wide, { x: 0.25, y: 0.5 }).left).toBe(0);
  });

  test('never leaves a gap, whatever the focus', () => {
    for (const x of [-1, 0, 0.3, 0.9, 2]) {
      const r = coverRect(band, wide, { x, y: x });
      expect(r.left).toBeLessThanOrEqual(0);
      expect(r.left + r.width).toBeGreaterThanOrEqual(band.width);
      expect(r.top).toBeLessThanOrEqual(0);
      expect(r.top + r.height).toBeGreaterThanOrEqual(band.height);
    }
  });

  test('an unmeasured view or picture draws nothing odd', () => {
    expect(coverRect({ width: 0, height: 0 }, wide, CENTRE)).toEqual({
      left: 0,
      top: 0,
      width: 0,
      height: 0,
    });
  });
});

describe('dragFocus', () => {
  test('the painting follows the finger', () => {
    // Dragging right by 100 shows more of the left: the focus moves left.
    const moved = dragFocus(CENTRE, 100, 0, band, wide);
    expect(moved.x).toBeCloseTo(0.375);
    expect(moved.y).toBeCloseTo(0.5);
  });

  test('stops at the edges', () => {
    expect(dragFocus(CENTRE, 5000, 0, band, wide).x).toBeCloseTo(0.25);
    expect(dragFocus(CENTRE, -5000, 0, band, wide).x).toBeCloseTo(0.75);
  });
});

describe('the place on the mesh', () => {
  test('round trips in whole percents', () => {
    const place = withFocus(
      withFocus(DEFAULT_PLACE, 'reading', { x: 0.2, y: 0.33 }),
      'chat',
      { x: 1, y: 0 },
    );
    const value = placeValue(place);
    expect(value).toEqual({ kind: 'text', value: '20,33;50,50;100,0' });
    expect(placeFromValue(value)).toEqual({
      reading: { x: 0.2, y: 0.33 },
      card: { x: 0.5, y: 0.5 },
      chat: { x: 1, y: 0 },
    });
    expect(placeFromValue('20,33;50,50;100,0')).toEqual(placeFromValue(value));
  });

  test('anything unreadable is centred', () => {
    expect(placeFromValue(null)).toEqual(DEFAULT_PLACE);
    expect(placeFromValue({ kind: 'int', value: 3 })).toEqual(DEFAULT_PLACE);
    expect(placeFromValue('x;;101,2')).toEqual(DEFAULT_PLACE);
    expect(placeFromValue('10,10').reading).toEqual({ x: 0.1, y: 0.1 });
    expect(placeFromValue('10,10').card).toEqual(CENTRE);
  });

  test('knows when nothing has moved', () => {
    expect(isDefaultPlace(DEFAULT_PLACE)).toBe(true);
    expect(
      isDefaultPlace(withFocus(DEFAULT_PLACE, 'card', { x: 0.1, y: 0.5 })),
    ).toBe(false);
  });
});
