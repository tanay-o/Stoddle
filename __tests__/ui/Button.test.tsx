// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button } from '../../src/ui/Button';

test('a button calls onPress', async () => {
  const onPress = jest.fn();
  await render(<Button title="Create circle" onPress={onPress} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Create circle' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('a busy button keeps its label in the layout, says it is busy and ignores taps', async () => {
  const onPress = jest.fn();
  await render(<Button title="Create circle" busy onPress={onPress} />);
  const button = screen.getByRole('button', { name: 'Create circle' });
  expect(button).toBeBusy();
  expect(button).toBeDisabled();
  // Still rendered, so the width doesn't change.
  expect(screen.getByText('Create circle')).toBeTruthy();
  await fireEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();
});
