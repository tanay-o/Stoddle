// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SavedLines } from '../../src/features/log/SavedLines';

const lines = [1, 2, 3, 4, 5].map(n => ({
  sessionId: `s${n}`,
  endedAt: n,
  title: `Line ${n}`,
  detail: null,
}));

test('three show, and the arrow opens the rest and closes them again', async () => {
  await render(<SavedLines lines={lines} noun="quotes" empty="None" />);
  expect(screen.getByText('Line 3')).toBeTruthy();
  expect(screen.queryByText('Line 4')).toBeNull();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Show all quotes' })),
  );
  expect(screen.getByText('Line 5')).toBeTruthy();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Show fewer quotes' })),
  );
  expect(screen.queryByText('Line 4')).toBeNull();
});

test('three or fewer have no arrow, and without onOpen no row is a button', async () => {
  await render(
    <SavedLines lines={lines.slice(0, 3)} noun="notes" empty="None" />,
  );
  expect(screen.queryByRole('button')).toBeNull();
});

test('with onOpen a tap gives the session', async () => {
  const onOpen = jest.fn();
  await render(
    <SavedLines lines={lines} noun="notes" empty="None" onOpen={onOpen} />,
  );
  await act(() => fireEvent.press(screen.getByText('Line 2')));
  expect(onOpen).toHaveBeenCalledWith('s2');
});

test('none says so', async () => {
  await render(<SavedLines lines={[]} noun="notes" empty="Nothing yet." />);
  expect(screen.getByText('Nothing yet.')).toBeTruthy();
});
