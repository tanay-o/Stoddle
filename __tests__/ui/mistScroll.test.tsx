// SPDX-License-Identifier: AGPL-3.0-or-later
import { act, renderHook } from '@testing-library/react-native';

import {
  MIST_STILL_MS,
  useMistScrollAt,
  useMistSignal,
} from '../../src/ui/mistScroll';
import type { MistSignal } from '../../src/ui/mistScroll';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function setup() {
  const signals: MistSignal[] = [];
  await renderHook(() => useMistSignal(signal => signals.push(signal)));
  const page = await renderHook(() => useMistScrollAt());
  return {
    signals,
    scroll: (...ys: number[]) => ys.forEach(y => page.result.current(y)),
    leave: () => page.unmount(),
  };
}

const still = () => act(async () => jest.advanceTimersByTime(MIST_STILL_MS));

test('it hears how far the page scrolls, up or down, and when it has stopped', async () => {
  const { signals, scroll } = await setup();
  scroll(0, 20, 60, 45);
  expect(signals).toEqual([20, 40, 15]);
  await still();
  expect(signals).toEqual([20, 40, 15, 'still']);
});

test('a page that keeps moving has not stopped', async () => {
  const { signals, scroll } = await setup();
  for (let y = 0; y <= 100; y += 20) {
    scroll(y);
    jest.advanceTimersByTime(MIST_STILL_MS - 50);
  }
  expect(signals).not.toContain('still');
});

test.each([0, -97])(
  'on a page that rests at %d, a pull past the top is not scrolling',
  async top => {
    const { signals, scroll } = await setup();
    scroll(top, top - 40, top - 80, top - 20, top);
    expect(signals).toEqual([]);
    scroll(top + 10);
    expect(signals).toEqual([10]);
  },
);

test('leaving a screen mid-scroll still says it stopped', async () => {
  const { signals, scroll, leave } = await setup();
  scroll(0, 100);
  await leave();
  await still();
  expect(signals).toEqual([100, 'still']);
});
