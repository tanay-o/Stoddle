// SPDX-License-Identifier: AGPL-3.0-or-later
/** The dial's two colours on a swipe from the screen's edge (1.2, F19). */
import React from 'react';
import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import { DialSwipeFace } from '../../src/features/DialSwipeFace';
import {
  beginSweep,
  closeSweep,
  sweepAlong,
  sweepIcon,
  sweepMain,
  sweepOld,
  useTabSwipe,
} from '../../src/features/tabSwipe';
import type { Sweep } from '../../src/features/tabSwipe';

const drag: Sweep = { from: 'Log', to: 'Me', closing: false };
const face = (tab: string) => <Text>{tab}</Text>;

beforeEach(() => {
  sweepAlong.value = 0;
  useTabSwipe.setState({ sweep: drag });
});

test('it holds the old face and the new one while the thumb moves', async () => {
  await render(<DialSwipeFace sweep={drag} face={face} />);
  expect(screen.getByText('Log')).toBeTruthy();
  expect(screen.getByText('Me')).toBeTruthy();
  expect(useTabSwipe.getState().sweep).toBe(drag);
});

test('once the colours have closed and the icon has settled it goes, ready for the next swipe', async () => {
  await render(<DialSwipeFace sweep={drag} face={face} />);
  beginSweep();
  expect([sweepOld.value, sweepMain.value]).toEqual([1, 1]);
  expect(sweepIcon.value).toBeGreaterThan(1);
  sweepAlong.value = 0.8;
  // The gesture closes it itself, before the new tab is drawn.
  await act(async () => closeSweep());
  expect([sweepOld.value, sweepMain.value, sweepIcon.value]).toEqual([0, 0, 1]);
  expect(useTabSwipe.getState().sweep).toBeNull();
  expect(sweepAlong.value).toBe(0);
});
