// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { NameEditScreen } from '../../src/features/me/NameEditScreen';
import { changeMyName } from '../../src/stores/circles';
import { useIdentity } from '../../src/stores/identity';

jest.mock('../../src/stores/circles', () => ({
  changeMyName: jest.fn(async () => true),
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const goBack = jest.fn();

test('a failed save says so under the field, without the raw error', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  (changeMyName as jest.Mock).mockRejectedValueOnce(new Error('Disk full'));
  useIdentity.setState({ name: 'Ada' } as never);
  await render(
    <NameEditScreen navigation={{ goBack } as never} route={{} as never} />,
  );
  await act(() => fireEvent.changeText(screen.getByLabelText('Name'), 'Ada L'));
  await act(async () => {
    fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  });
  expect(screen.getByText('Unable to save your name. Try again.')).toBeTruthy();
  expect(screen.queryByText(/Disk full/)).toBeNull();
  expect(goBack).not.toHaveBeenCalled();
});
