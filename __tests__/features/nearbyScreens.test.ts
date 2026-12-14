// SPDX-License-Identifier: AGPL-3.0-or-later
import { isNearbyScreen } from '../../src/features/nearbyScreens';

describe('isNearbyScreen', () => {
  it('counts every screen in Circles, Messages and Events', () => {
    expect(isNearbyScreen('Circles', 'CirclesList')).toBe(true);
    expect(isNearbyScreen('Circles', 'CircleHome')).toBe(true);
    expect(isNearbyScreen('Messages', 'MessagesHome')).toBe(true);
    expect(isNearbyScreen('Events', undefined)).toBe(true);
  });
  it('counts lending and Friends only in Log and Me', () => {
    expect(isNearbyScreen('Log', 'Lend')).toBe(true);
    expect(isNearbyScreen('Me', 'Friends')).toBe(true);
    expect(isNearbyScreen('Log', 'LogHome')).toBe(false);
    expect(isNearbyScreen('Log', 'Book')).toBe(false);
    expect(isNearbyScreen('Me', 'MeHome')).toBe(false);
    expect(isNearbyScreen('Me', undefined)).toBe(false);
  });
});
