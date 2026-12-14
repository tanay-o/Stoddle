// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  SWIPE_DISTANCE,
  SWIPE_VELOCITY,
  swipeIntent,
} from '../../src/domain/coverSwipe';

describe('swipeIntent', () => {
  it('a drag down far enough logs reading', () => {
    expect(swipeIntent(0, 50, 0)).toBe('log');
  });

  it('a drag up far enough opens View more', () => {
    expect(swipeIntent(0, -50, 0)).toBe('more');
  });

  it('a short drag does nothing', () => {
    expect(swipeIntent(0, 20, 0)).toBeNull();
  });

  it('a quick flick counts even when short', () => {
    expect(swipeIntent(0, 10, 800)).toBe('log');
    expect(swipeIntent(0, -10, -700)).toBe('more');
  });

  it('a diagonal drag is left to the shelf to turn', () => {
    expect(swipeIntent(40, 50, 0)).toBeNull();
  });

  it('uses 40 pt and 600 pt/s as its thresholds', () => {
    expect(SWIPE_DISTANCE).toBe(40);
    expect(SWIPE_VELOCITY).toBe(600);
    expect(swipeIntent(0, 40, 0)).toBe('log');
    expect(swipeIntent(0, 0, 0)).toBeNull();
  });
});
