// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DialScreen } from '../../src/features/me/DialScreen';
import { useGems } from '../../src/stores/gems';

const setHidden = jest.fn(async () => {});
const move = jest.fn(async () => {});

beforeEach(() => {
  jest.clearAllMocks();
  useGems.setState({
    earned: ['circles', 'log', 'me'],
    prefs: { order: [], hidden: ['circles'] },
    setHidden,
    move,
  });
});

test('earned gems have a switch and moves; Me is always on; Events waits to be earned', async () => {
  await render(<DialScreen />);
  expect(screen.getByLabelText('Show Circles on the dial').props.value).toBe(
    false,
  );
  expect(screen.getByLabelText('Show Shelf on the dial').props.value).toBe(true);
  expect(screen.queryByLabelText('Show Me on the dial')).toBeNull();
  expect(screen.getByText('Always on')).toBeTruthy();
  expect(screen.getByLabelText(/^Events, not earned yet\./)).toBeTruthy();

  await act(() =>
    fireEvent(
      screen.getByLabelText('Show Circles on the dial'),
      'valueChange',
      true,
    ),
  );
  expect(setHidden).toHaveBeenCalledWith('circles', false);

  await act(() => fireEvent.press(screen.getByLabelText('Move Me up')));
  expect(move).toHaveBeenCalledWith('me', -1);
});
