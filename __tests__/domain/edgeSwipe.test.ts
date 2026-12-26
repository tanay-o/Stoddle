// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  EDGE_WIDTH,
  END_GIVE,
  PULL_MOST,
  edgeAt,
  edgesChangeTabs,
  follow,
  settles,
  tabAfter,
} from '../../src/domain/edgeSwipe';

const WIDTH = 390;

describe('where a swipe starts', () => {
  test('only a strip at each edge counts', () => {
    expect(edgeAt(0, WIDTH)).toBe('left');
    expect(edgeAt(EDGE_WIDTH, WIDTH)).toBe('left');
    expect(edgeAt(EDGE_WIDTH + 1, WIDTH)).toBeNull();
    expect(edgeAt(WIDTH / 2, WIDTH)).toBeNull();
    expect(edgeAt(WIDTH - EDGE_WIDTH - 1, WIDTH)).toBeNull();
    expect(edgeAt(WIDTH - EDGE_WIDTH, WIDTH)).toBe('right');
    expect(edgeAt(WIDTH, WIDTH)).toBe('right');
  });
});

describe('whether it counts when the thumb lets go', () => {
  const left = { edge: 'left', width: WIDTH } as const;
  const right = { edge: 'right', width: WIDTH } as const;

  test('far enough counts, however slow', () => {
    expect(settles({ ...left, moved: 100, speed: 0 })).toBe(true);
    expect(settles({ ...right, moved: -100, speed: 0 })).toBe(true);
  });

  test('a short, slow one does not', () => {
    expect(settles({ ...left, moved: 40, speed: 100 })).toBe(false);
    expect(settles({ ...right, moved: -40, speed: -100 })).toBe(false);
  });

  test('a short flick counts, but not a twitch', () => {
    expect(settles({ ...left, moved: 30, speed: 900 })).toBe(true);
    expect(settles({ ...right, moved: -30, speed: -900 })).toBe(true);
    expect(settles({ ...left, moved: 6, speed: 900 })).toBe(false);
  });

  test('flicked back towards the edge it is called off, however far it was', () => {
    expect(settles({ ...left, moved: 200, speed: -600 })).toBe(false);
    expect(settles({ ...right, moved: -200, speed: 600 })).toBe(false);
  });

  test('moving out over its own edge never counts', () => {
    expect(settles({ ...left, moved: -120, speed: -900 })).toBe(false);
    expect(settles({ ...right, moved: 120, speed: 900 })).toBe(false);
  });
});

describe('how far the page follows', () => {
  test('a little, less the further it goes, and never past its most', () => {
    expect(follow(0, 'left')).toBe(0);
    const near = follow(40, 'left');
    const far = follow(120, 'left');
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(40);
    expect(far).toBeGreaterThan(near);
    expect(far - near).toBeLessThan(2 * near);
    expect(follow(5000, 'left')).toBeLessThanOrEqual(PULL_MOST);
  });

  test('the right edge pulls it the other way', () => {
    expect(follow(-80, 'right')).toBe(-follow(80, 'left'));
  });

  test('it never follows out over its own edge', () => {
    expect(follow(-50, 'left')).toBe(0);
    expect(follow(50, 'right')).toBe(0);
  });
});

describe('which tab comes', () => {
  const order = ['Log', 'Messages', 'Circles', 'Events', 'Me'];

  test('the right edge brings the next one, the left the one before', () => {
    expect(tabAfter(order, 'Messages', 'right')).toBe('Circles');
    expect(tabAfter(order, 'Messages', 'left')).toBe('Log');
  });

  test('it stops at both ends', () => {
    expect(tabAfter(order, 'Log', 'left')).toBeNull();
    expect(tabAfter(order, 'Me', 'right')).toBeNull();
  });

  test("it follows the reader's own order, without gems not earned", () => {
    const own = ['Me', 'Log', 'Messages'];
    expect(tabAfter(own, 'Me', 'right')).toBe('Log');
    expect(tabAfter(own, 'Me', 'left')).toBeNull();
    expect(tabAfter(own, 'Messages', 'right')).toBeNull();
  });

  test('a tab that is not on the dial has no neighbours', () => {
    expect(tabAfter(['Log', 'Me'], 'Events', 'right')).toBeNull();
    expect(tabAfter(['Log', 'Me'], 'Events', 'left')).toBeNull();
  });
});

test('at the first and last tab the page gives less', () => {
  expect(follow(1000, 'left', END_GIVE)).toBeCloseTo(END_GIVE);
  expect(follow(-1000, 'right', END_GIVE)).toBeCloseTo(-END_GIVE);
});

describe('when the edges change tabs', () => {
  const now = {
    platform: 'ios',
    onDial: true,
    firstPage: true,
    dialHidden: false,
    dialOpen: false,
    logUp: false,
    walkthrough: false,
  };

  test("on a tab's first page, with the dial at rest", () => {
    expect(edgesChangeTabs(now)).toBe(true);
  });

  test.each([
    ['a page you opened', { firstPage: false }],
    ['a tab that is not on the dial', { onDial: false }],
    ['a hidden dial', { dialHidden: true }],
    ['an open dial', { dialOpen: true }],
    ['Log reading', { logUp: true }],
    ['a walkthrough', { walkthrough: true }],
    ['Android, until it is tried on a phone', { platform: 'android' }],
  ])('not on or with %s', (_, change) => {
    expect(edgesChangeTabs({ ...now, ...change })).toBe(false);
  });
});
