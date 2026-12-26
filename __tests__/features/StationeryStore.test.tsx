// SPDX-License-Identifier: AGPL-3.0-or-later
/** Picking something to stick on a page (1.2, F24). What is drawn is tested in `stationeryScene`. */
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StationeryStore } from '../../src/features/log/StationeryStore';
import { swipeBack } from '../../test-support/swipeBack';

jest.mock('../../src/ui/stationerySkin', () => ({
  makeStationerySkin: () => ({}),
  stationeryLook: (item: unknown) => item,
}));
jest.mock('../../src/ui/stationeryScene', () => ({ drawStore: () => {} }));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, bottom: 34, left: 0, right: 0 },
};
const onPick = jest.fn();
const onClose = jest.fn();
beforeEach(async () => {
  jest.clearAllMocks();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <GestureHandlerRootView>
        <StationeryStore onPick={onPick} onClose={onClose} />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
});
const stage = () => screen.getByTestId('stationery-stage');
const act = (actionName: string) =>
  fireEvent(stage(), 'accessibilityAction', { nativeEvent: { actionName } });

test('the pouch opens on sticky notes, and gives back the one in front', async () => {
  expect(stage().props.accessibilityValue.text).toBe(
    'Snap pouch, Sticky notes and page tabs',
  );
  await fireEvent.press(screen.getByText('Open'));
  expect(stage().props.accessibilityLabel).toBe('Sticky notes');
  await fireEvent.press(screen.getByLabelText('Heart'));
  await fireEvent.press(screen.getByText('Add to page'));
  expect(onPick).toHaveBeenCalledWith({
    kind: 'note',
    colour: 'normal-Yellow',
    shape: 'heart',
  });
});

test('the room under the package is the same with and without shapes', async () => {
  const room = () =>
    StyleSheet.flatten(screen.getByTestId('stationery-foot').props.style)
      .minHeight;
  const closed = room();
  await fireEvent.press(screen.getByText('Open'));
  expect(room()).toBe(closed);
  await fireEvent.press(screen.getByRole('tab', { name: 'Page tabs' }));
  expect(room()).toBe(closed);
});

test('a page tab has no shape to choose', async () => {
  await fireEvent.press(screen.getByText('Open'));
  await fireEvent.press(screen.getByRole('tab', { name: 'Page tabs' }));
  expect(screen.queryByLabelText('Heart')).toBeNull();
  await fireEvent.press(screen.getByText('Add to page'));
  expect(onPick).toHaveBeenCalledWith({ kind: 'tab', colour: 'normal-Yellow' });
});

test('the bag is reached without a swipe, and holds strips only', async () => {
  await act('increment');
  expect(screen.getByText('See-through bag')).toBeTruthy();
  await act('activate');
  expect(screen.queryByRole('tab', { name: 'Page tabs' })).toBeNull();
  await fireEvent.press(screen.getByText('Add to page'));
  expect(onPick).toHaveBeenCalledWith({
    kind: 'strip',
    colour: 'normal-Yellow',
  });
});

test.each([
  ['Back', () => fireEvent.press(screen.getByLabelText('Back'))],
  ['a swipe in from the left edge', () => swipeBack('stationery-store')],
])('%s closes the open package first, then the store', async (_, back) => {
  await fireEvent.press(screen.getByText('Open'));
  await back();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByText('Open')).toBeTruthy();
  await back();
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('it opens at the package that was tapped, still closed', async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <GestureHandlerRootView>
        <StationeryStore first={1} onPick={onPick} onClose={onClose} />
      </GestureHandlerRootView>
    </SafeAreaProvider>,
  );
  expect(stage().props.accessibilityValue.text).toBe(
    'See-through bag, Paper strips',
  );
  expect(screen.getByText('Open')).toBeTruthy();
});
