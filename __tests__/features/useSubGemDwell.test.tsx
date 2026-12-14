// SPDX-License-Identifier: AGPL-3.0-or-later
import { act, renderHook } from '@testing-library/react-native';

import { OUTER, SUB_GEM_HOLD_MS } from '../../src/domain/dial';
import { useSubGemDwell } from '../../src/features/useSubGemDwell';

const onReveal = jest.fn();

async function setup() {
  const { result } = await renderHook(() =>
    useSubGemDwell(SUB_GEM_HOLD_MS, onReveal),
  );
  return result;
}

const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(() => {
  onReveal.mockClear();
  jest.useFakeTimers();
});

afterEach(() => jest.useRealTimers());

test('the hold is 0.33 seconds', () => {
  expect(SUB_GEM_HOLD_MS).toBe(330);
});

test('nothing shows before the hold time', async () => {
  const dwell = await setup();
  dwell.current.lit(0);
  await advance(329);
  expect(onReveal).not.toHaveBeenCalled();
  await advance(1);
  expect(onReveal.mock.calls).toEqual([[0, true]]);
});

test('moving to another tab restarts the hold', async () => {
  const dwell = await setup();
  dwell.current.lit(0);
  await advance(200);
  dwell.current.lit(1);
  await advance(200);
  expect(onReveal).not.toHaveBeenCalled();
  await advance(130);
  expect(onReveal.mock.calls).toEqual([[1, true]]);
});

test('back at the centre cancels', async () => {
  const dwell = await setup();
  dwell.current.lit(0);
  dwell.current.lit(-1);
  await advance(1000);
  expect(onReveal).not.toHaveBeenCalled();
});

test('after a reveal, another tab shows at once', async () => {
  const dwell = await setup();
  dwell.current.lit(0);
  await advance(SUB_GEM_HOLD_MS);
  dwell.current.lit(2);
  expect(onReveal.mock.calls).toEqual([
    [0, true],
    [2, false],
  ]);
});

test('an outer gem changes nothing', async () => {
  const dwell = await setup();
  dwell.current.lit(0);
  await advance(SUB_GEM_HOLD_MS);
  dwell.current.lit(OUTER + 1);
  await advance(1000);
  expect(onReveal.mock.calls).toEqual([[0, true]]);
});

test('reset forgets the reveal and cancels', async () => {
  const dwell = await setup();
  dwell.current.lit(0);
  dwell.current.reset();
  await advance(1000);
  expect(onReveal).not.toHaveBeenCalled();

  dwell.current.lit(0);
  await advance(SUB_GEM_HOLD_MS);
  dwell.current.reset();
  onReveal.mockClear();
  dwell.current.lit(1);
  await advance(SUB_GEM_HOLD_MS - 1);
  expect(onReveal).not.toHaveBeenCalled();
  await advance(1);
  expect(onReveal.mock.calls).toEqual([[1, true]]);
});

test('reveal() is immediate', async () => {
  const dwell = await setup();
  dwell.current.reveal(3);
  dwell.current.reveal(1);
  expect(onReveal.mock.calls).toEqual([
    [3, true],
    [1, false],
  ]);
});
