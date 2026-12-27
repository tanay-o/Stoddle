// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import { DialTabFace } from '../../src/features/DialTabFace';
import type { TabName } from '../../src/features/tabBadges';

const hidden = { includeHiddenElements: true };
const face = (tab: TabName, still = false) => (
  <DialTabFace tab={tab} still={still} face={name => <Text>{name}</Text>} />
);
const sweep = () => screen.queryByTestId('dial-tab-sweep', hidden);
const wait = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('a new tab: the colours play, and the new icon is left', async () => {
  await render(face('Circles'));
  expect(sweep()).toBeNull();
  await screen.rerender(face('Messages'));
  expect(sweep()).toBeTruthy();
  expect(screen.getByTestId('dial-face-Messages', hidden)).toBeTruthy();
  await wait(1500);
  expect(sweep()).toBeNull();
  expect(screen.queryByText('Circles', hidden)).toBeNull();
});

test('a thumb that moves straight on changes the icon under the same colours', async () => {
  await render(face('Circles'));
  await screen.rerender(face('Messages'));
  await screen.rerender(face('Me'));
  expect(screen.getByText('Circles', hidden)).toBeTruthy();
  expect(screen.getByTestId('dial-face-Me', hidden)).toBeTruthy();
  await wait(1500);
  expect(sweep()).toBeNull();
});

test('with Reduce Motion, or in an edge swipe, it just changes', async () => {
  await render(face('Circles', true));
  await screen.rerender(face('Messages', true));
  expect(sweep()).toBeNull();
  expect(screen.getByText('Messages', hidden)).toBeTruthy();
});
