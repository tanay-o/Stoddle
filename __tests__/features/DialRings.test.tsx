// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { makeMutable } from 'react-native-reanimated';

import type { WaitingKind } from '../../src/domain/friendsBar';
import { DialRing } from '../../src/features/DialRings';

const hidden = { includeHiddenElements: true };
const progress = makeMutable(0);
const size = makeMutable(1);
const ring = (kinds: WaitingKind[], all = kinds, still = false) => (
  <DialRing
    kinds={kinds}
    all={all}
    progress={progress}
    still={still}
    size={size}
  />
);
const coming = () => screen.queryByTestId('dial-ring-coming', hidden);

test('with nothing waiting there is no ring', async () => {
  await render(ring([]));
  expect(screen.toJSON()).toBeNull();
});

test('a new kind comes in from the rim, then takes its place on the ring', async () => {
  jest.useFakeTimers();
  await render(ring(['message']));
  expect(coming()).toBeNull();
  await screen.rerender(ring(['message', 'request']));
  expect(coming()).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  expect(screen.getByTestId('dial-ring-message-request', hidden)).toBeTruthy();
  expect(coming()).toBeNull();
  jest.useRealTimers();
});

test('changing tabs is no arrival: the colour was waiting already', async () => {
  await render(ring(['message'], ['message', 'request']));
  await screen.rerender(ring(['request'], ['message', 'request']));
  expect(coming()).toBeNull();
  expect(screen.getByTestId('dial-ring-request', hidden)).toBeTruthy();
});

test('with Reduce Motion it is simply there', async () => {
  await render(ring([], [], true));
  await screen.rerender(ring(['book'], ['book'], true));
  expect(coming()).toBeNull();
  expect(screen.getByTestId('dial-ring-book', hidden)).toBeTruthy();
});
