// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AboutEditScreen } from '../../src/features/me/AboutEditScreen';
import { changeMyProfile } from '../../src/stores/circles';
import { useIdentity } from '../../src/stores/identity';

jest.mock('../../src/stores/circles', () => ({
  changeMyProfile: jest.fn(async () => {}),
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const goBack = jest.fn();
const save = changeMyProfile as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  useIdentity.setState({ about: 'Slow reader' } as never);
});

async function renderAbout() {
  await render(
    <AboutEditScreen navigation={{ goBack } as never} route={{} as never} />,
  );
}

const saveButton = () => screen.getByRole('button', { name: 'Save' });

test('Save waits for a change, then saves About and goes back', async () => {
  await renderAbout();
  expect(saveButton()).toBeDisabled();
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('About'), 'Loves Russians'),
  );
  expect(saveButton()).toBeEnabled();
  await act(() => fireEvent.press(saveButton()));
  expect(save).toHaveBeenCalledWith({ about: 'Loves Russians' });
  expect(goBack).toHaveBeenCalled();
});

test('the counter shows only in the last 10 characters', async () => {
  await renderAbout();
  expect(screen.queryByText(/ left$/)).toBeNull();
  await act(() =>
    fireEvent.changeText(screen.getByLabelText('About'), 'x'.repeat(75)),
  );
  expect(screen.getByText('5 left')).toBeTruthy();
});

test('a failed save says so under the field, without the raw error', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  save.mockRejectedValueOnce(new Error('Disk full'));
  await renderAbout();
  await act(() => fireEvent.changeText(screen.getByLabelText('About'), 'x'));
  await act(() => fireEvent.press(saveButton()));
  expect(
    screen.getByText('Unable to save your About. Try again.'),
  ).toBeTruthy();
  expect(screen.queryByText(/Disk full/)).toBeNull();
  expect(goBack).not.toHaveBeenCalled();
});

test('About can be cleared', async () => {
  await renderAbout();
  await act(() => fireEvent.changeText(screen.getByLabelText('About'), ''));
  await act(() => fireEvent.press(saveButton()));
  expect(save).toHaveBeenCalledWith({ about: '' });
});
