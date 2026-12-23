// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AppearanceScreen } from '../../src/features/me/AppearanceScreen';
import {
  INTERNET_FOOTER,
  PrivacyScreen,
} from '../../src/features/me/PrivacyScreen';
import { useAppearance } from '../../src/stores/appearance';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const setDialIntro = jest.fn(async () => {});
const setInternet = jest.fn(async () => {});
const chooseTheme = jest.fn(async () => {});
const navigate = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  useAppearance.setState({
    choice: 'system',
    dialIntro: true,
    haptics: true,
    theme: 'oldBook',
    chooseTheme,
    setDialIntro,
    internet: 'ask',
    setInternet,
  });
});

test('there is no accent to pick, and the switches work', async () => {
  await render(
    <AppearanceScreen navigation={{ navigate } as any} route={{} as any} />,
  );
  expect(screen.queryByText('Accent')).toBeNull();
  expect(screen.queryByRole('radio', { name: 'Buckram' })).toBeNull();
  // 0.9.2: one font, so there is nothing to pick.
  expect(screen.queryByText('Font')).toBeNull();

  await act(() =>
    fireEvent(screen.getByLabelText('Intro animations'), 'valueChange', false),
  );
  expect(setDialIntro).toHaveBeenCalledWith(false);
});

test('Privacy & Security: internet lookups ask each time by default, say what is sent, and can be turned off', async () => {
  await render(
    <PrivacyScreen navigation={{ navigate } as any} route={{} as any} />,
  );
  expect(screen.getByRole('tab', { name: 'Ask each time' })).toBeSelected();
  expect(screen.getByText(INTERNET_FOOTER)).toBeTruthy();
  await act(() => fireEvent.press(screen.getByRole('tab', { name: 'Never' })));
  expect(setInternet).toHaveBeenCalledWith('never');
});

test('Privacy & Security holds people nearby, blocked people and permissions; reset moved out', async () => {
  await render(
    <PrivacyScreen navigation={{ navigate } as any} route={{} as any} />,
  );
  expect(screen.getByLabelText('Remember people nearby')).toBeTruthy();
  expect(screen.getByText('Clear nearby history')).toBeTruthy();
  expect(screen.queryByText('Reset this phone')).toBeNull();
  await act(() => fireEvent.press(screen.getByText('Blocked people')));
  expect(navigate).toHaveBeenLastCalledWith('Blocked');
  await act(() => fireEvent.press(screen.getByText('Permissions')));
  expect(navigate).toHaveBeenLastCalledWith('Permissions');
});

test('Appearance holds the look and the dial: no haptics, lookups or import', async () => {
  await render(
    <AppearanceScreen navigation={{ navigate } as any} route={{} as any} />,
  );
  await act(() => fireEvent.press(screen.getByText('Dial')));
  expect(navigate).toHaveBeenLastCalledWith('Dial');
  for (const elsewhere of [
    'Haptics',
    'Celebrations',
    'Internet lookups',
    'Import your books',
  ])
    expect(screen.queryByText(elsewhere)).toBeNull();
});

test('Theme offers five, Old book first; a tap picks another', async () => {
  await render(
    <AppearanceScreen navigation={{ navigate } as any} route={{} as any} />,
  );
  for (const name of ['Old book', 'Sky', 'Mauve', 'Sage', 'Lavender'])
    expect(screen.getByRole('radio', { name })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Old book' })).toBeSelected();

  await act(() => fireEvent.press(screen.getByRole('radio', { name: 'Sky' })));
  expect(chooseTheme).toHaveBeenCalledWith('sky');
});

test('each theme brings its own colours, with nothing more to pick', async () => {
  useAppearance.setState({ theme: 'sky' });
  await render(
    <AppearanceScreen navigation={{ navigate } as any} route={{} as any} />,
  );
  expect(screen.getByRole('radio', { name: 'Sky' })).toBeSelected();
  expect(screen.queryByRole('radio', { name: 'Moss' })).toBeNull();
  expect(screen.queryByText(/accent/i)).toBeNull();
});
