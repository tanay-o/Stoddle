// SPDX-License-Identifier: AGPL-3.0-or-later
/** The dial's two colours on a swipe from the screen's edge (1.2, F19). */
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import { DialSwipeFace } from '../../src/features/DialSwipeFace';
import {
  beginSweep,
  callOffSweep,
  closeSweep,
  dropSweep,
  sweepAlong,
  sweepIcon,
  sweepMain,
  sweepOld,
  sweepTurn,
  useTabSwipe,
} from '../../src/features/tabSwipe';
import type { Sweep } from '../../src/features/tabSwipe';

let drag: Sweep;
const face = (tab: string) => <Text>{tab}</Text>;

beforeEach(() => {
  beginSweep();
  drag = { id: sweepTurn.value, from: 'Log', to: 'Me', closing: false };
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
  expect([sweepOld.value, sweepMain.value]).toEqual([1, 1]);
  expect(sweepIcon.value).toBeGreaterThan(1);
  sweepAlong.value = 0.8;
  // The gesture closes it itself, before the new tab is drawn.
  await act(async () => closeSweep('Log'));
  expect([sweepOld.value, sweepMain.value, sweepIcon.value]).toEqual([0, 0, 1]);
  expect(useTabSwipe.getState().sweep).toBeNull();
});

test('called off, the colour goes back to the rim and the face goes', async () => {
  await render(<DialSwipeFace sweep={drag} face={face} />);
  sweepAlong.value = 0.5;
  await act(async () => callOffSweep());
  expect(sweepAlong.value).toBe(0);
  expect(useTabSwipe.getState().sweep).toBeNull();
});

/** How much of the old face shows. */
const oldShown = () =>
  StyleSheet.flatten(screen.getByTestId('dial-swipe-old').props.style).opacity;

test('another swipe that starts before it has gone never brings its old logo back', async () => {
  await render(<DialSwipeFace sweep={drag} face={face} />);
  const went = { ...drag, closing: true };
  await act(async () => closeSweep('Log'));
  useTabSwipe.setState({ sweep: went });
  // The next swipe takes the colours before anything is drawn for it.
  await act(async () => beginSweep());
  await screen.rerender(<DialSwipeFace sweep={went} face={face} />);
  expect(oldShown()).toBe(0);
});

test('one called off keeps the old logo when another starts, not the one it never reached', async () => {
  await act(async () => beginSweep());
  await render(<DialSwipeFace sweep={drag} face={face} />);
  expect(oldShown()).toBe(1);
});

test('a face only ever takes itself off, not the next swipe’s', () => {
  const next = { ...drag, id: drag.id + 1 };
  useTabSwipe.setState({ sweep: next });
  dropSweep(drag.id);
  expect(useTabSwipe.getState().sweep).toBe(next);
});
