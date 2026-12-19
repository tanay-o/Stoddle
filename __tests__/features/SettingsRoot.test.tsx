// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SETTINGS_INDEX } from '../../src/domain/settingsSearch';
import { SettingsScreen } from '../../src/features/me/SettingsScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useLibrary } from '../../src/stores/library';
import { useIdentity } from '../../src/stores/identity';
import { useSyncHealth } from '../../src/stores/syncHealth';

jest.mock('../../src/stores/demo', () => {
  const { create } = require('zustand');
  return {
    useDemo: create(() => ({
      phase: 'none',
      progress: 0,
      load: async () => {},
    })),
    addDemo: jest.fn(async () => {}),
    removeDemo: jest.fn(async () => {}),
  };
});
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const navigate = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  useSyncHealth.getState().reset();
  useIdentity.setState({
    name: 'Ada',
    address: 'off1test',
    about: '',
    picture: 'initials',
    symbol: null,
    colour: null,
    photo: null,
  } as never);
});

async function renderSettings() {
  await render(
    <SettingsScreen navigation={{ navigate } as never} route={{} as never} />,
  );
  await act(() => new Promise<void>(done => setTimeout(done, 0)));
}

const press = (text: string) =>
  act(() => fireEvent.press(screen.getByText(text)));

test('the profile card and each category open their own page, in order', async () => {
  await renderSettings();
  const rows: [string, string][] = [
    ['Ada', 'ProfileSettings'],
    ['Notifications', 'NotificationSettings'],
    ['Appearance', 'Appearance'],
    ['Haptics & Celebrations', 'Feedback'],
    ['General', 'General'],
    ['Reading', 'ReadingSettings'],
    ['Privacy & Security', 'Privacy'],
    ['Permissions & Sync', 'Permissions'],
  ];
  for (const [title, route] of rows) {
    await press(title);
    expect(navigate).toHaveBeenLastCalledWith(route);
  }
  const tree = JSON.stringify(screen.toJSON());
  const at = rows.map(([title]) => tree.indexOf(`"${title}"`));
  expect([...at].sort((a, b) => a - b)).toEqual(at);
});

test('the main page holds categories only, not their settings', async () => {
  await renderSettings();
  for (const inside of [
    'Picture',
    'Import a library',
    'Haptics',
    'Reset this phone',
  ])
    expect(screen.queryByText(inside)).toBeNull();
});

test('searching replaces the categories with matches, and a tap opens the page', async () => {
  await renderSettings();
  const field = screen.getByLabelText('Search settings');
  await act(() => fireEvent.changeText(field, 'haptic'));
  expect(screen.queryByText('General')).toBeNull();
  await press('Haptics');
  expect(navigate).toHaveBeenLastCalledWith('Feedback');

  await act(() => fireEvent.changeText(field, 'zzzz'));
  expect(screen.getByText('No Results')).toBeTruthy();

  await act(() => fireEvent.press(screen.getByLabelText('Clear search')));
  expect(screen.getByText('General')).toBeTruthy();
});

test('every search result leads to a page the Me stack has', () => {
  const navigator: string = require('fs').readFileSync(
    'src/features/me/MeNavigator.tsx',
    'utf8',
  );
  for (const { route } of SETTINGS_INDEX)
    expect(navigator).toContain(`name="${route}"`);
});

const { addDemo, removeDemo, useDemo } = jest.requireMock(
  '../../src/stores/demo',
);
const phase = (next: string, progress = 0) =>
  act(() => useDemo.setState({ phase: next, progress }));

test('one button adds the demo, shows how far it is, then removes it, asking first', async () => {
  useAppearance.setState({ internet: 'never' });
  await renderSettings();
  expect(screen.queryByRole('progressbar')).toBeNull();
  await press('Add the demo');
  expect(addDemo).toHaveBeenCalledWith({ lookups: false });

  await phase('adding', 0.45);
  expect(screen.queryByText('Add the demo')).toBeNull();
  expect(screen.getByText('45%')).toBeTruthy();
  expect(
    screen.getByRole('progressbar').props.accessibilityValue,
  ).toMatchObject({ now: 45 });
  // The picks wait their turn, below the bar.
  expect(
    screen.getByRole('button', { name: 'Add Stoddle picks' }),
  ).toBeDisabled();

  await phase('added');
  expect(screen.queryByRole('progressbar')).toBeNull();
  await press('Remove all demo things');
  expect(removeDemo).not.toHaveBeenCalled();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Remove Demo' })),
  );
  expect(removeDemo).toHaveBeenCalled();
  await phase('none');
});

test('the picks button under it adds them, then removes the ones left', async () => {
  const addPicks = jest.fn(async () => ({
    added: 1,
    already: 0,
    missingCovers: 0,
  }));
  useLibrary.setState({ books: [], addPicks });
  await renderSettings();
  await press('Add Stoddle picks');
  expect(addPicks).not.toHaveBeenCalled();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Add Books' })),
  );
  expect(addPicks).toHaveBeenCalled();
  await act(() =>
    useLibrary.setState({ books: [{ id: 'p', pick: true } as never] }),
  );
  expect(screen.queryByText('Add Stoddle picks')).toBeNull();
  expect(screen.getByText('Remove Stoddle picks')).toBeTruthy();
  await act(() => useLibrary.setState({ books: [] }));
});

test("a row on top says what stands in sync's way, only while something does", async () => {
  useIdentity.setState({ meshStatus: 'running' });
  await renderSettings();
  expect(screen.queryByText('Bluetooth Is Off')).toBeNull();
  await act(async () =>
    useSyncHealth.setState({ access: 'allowed', bluetoothOn: false }),
  );
  await press('Bluetooth Is Off');
  expect(navigate).toHaveBeenLastCalledWith('Permissions');
  const tree = JSON.stringify(screen.toJSON());
  expect(tree.indexOf('Bluetooth Is Off')).toBeLessThan(tree.indexOf('"Ada"'));
});
