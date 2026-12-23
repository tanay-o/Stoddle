// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { useConfirm } from '../../src/ui/useConfirm';
import type { Confirmation } from '../../src/ui/useConfirm';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

function Asker({ confirmation }: { confirmation: Confirmation }) {
  const { ask, sheet } = useConfirm();
  return (
    <>
      <Text onPress={() => ask(confirmation)}>Ask</Text>
      {sheet}
    </>
  );
}

const leave = (onPress: () => void, over: Partial<Confirmation> = {}) => ({
  message:
    "You won't get this circle's news any more. What you shared stays with them.",
  action: { title: 'Leave circle', destructive: true, onPress },
  ...over,
});

async function open(confirmation: Confirmation) {
  await render(<Asker confirmation={confirmation} />);
  await act(() => fireEvent.press(screen.getByText('Ask')));
}

test('asking shows the message, the action and Cancel', async () => {
  await open(leave(jest.fn(), { title: 'Leave?' }));
  expect(screen.getByText('Leave?')).toBeTruthy();
  expect(
    screen.getByText(
      "You won't get this circle's news any more. What you shared stays with them.",
    ),
  ).toBeTruthy();
  expect(screen.getByText('Leave circle')).toBeTruthy();
  expect(screen.getByText('Cancel')).toBeTruthy();
});

test('the action runs once and closes the sheet', async () => {
  const run = jest.fn();
  await open(leave(run));
  await act(() => fireEvent.press(screen.getByText('Leave circle')));
  expect(run).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Leave circle')).toBeNull();
});

test('Cancel runs nothing', async () => {
  const run = jest.fn();
  await open(leave(run));
  await act(() => fireEvent.press(screen.getByText('Cancel')));
  expect(run).not.toHaveBeenCalled();
  expect(screen.queryByText('Leave circle')).toBeNull();
});

test('a tap outside runs nothing', async () => {
  const run = jest.fn();
  await open(leave(run));
  await act(() => fireEvent.press(screen.getByLabelText('Close')));
  expect(run).not.toHaveBeenCalled();
  expect(screen.queryByText('Leave circle')).toBeNull();
});

test('the way back can be named', async () => {
  await open(leave(jest.fn(), { cancelTitle: 'Keep it' }));
  expect(screen.getByText('Keep it')).toBeTruthy();
  expect(screen.queryByText('Cancel')).toBeNull();
});
