// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DEMO_ADDS } from '../../src/domain/demo';
import { SETTINGS_INDEX } from '../../src/domain/settingsSearch';
import { SettingsScreen } from '../../src/features/me/SettingsScreen';
import { useAppearance } from '../../src/stores/appearance';
import { useLibrary } from '../../src/stores/library';
import { useIdentity } from '../../src/stores/identity';
import { useSyncHealth } from '../../src/stores/syncHealth';

jest.mock('../../src/ui/demoPictures', () => ({
  paintDemoPictures: jest.fn(),
}));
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
    ['Haptics & celebrations', 'Feedback'],
    ['General', 'General'],
    ['Reading', 'ReadingSettings'],
    ['Privacy & security', 'Privacy'],
    ['Permissions & sync', 'Permissions'],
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
    'Import your books',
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
  expect(screen.getByText('Nothing found')).toBeTruthy();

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
  // What it adds is said first, with a page that says where to look.
  expect(screen.getByText(DEMO_ADDS)).toBeTruthy();
  await press('What the demo shows');
  expect(navigate).toHaveBeenCalledWith('DemoGuide');
  await press('Add the demo');
  expect(addDemo).toHaveBeenCalledWith({
    lookups: false,
    paint: expect.any(Function),
  });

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
  await press('Remove the demo');
  expect(removeDemo).not.toHaveBeenCalled();
  await act(() =>
    fireEvent.press(
      screen.getAllByRole('button', { name: 'Remove the demo' }).at(-1)!,
    ),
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
  useAppearance.setState({ internet: 'ask' });
  useLibrary.setState({ books: [], addPicks });
  await renderSettings();
  await press('Add Stoddle picks');
  expect(addPicks).not.toHaveBeenCalled();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Add them' })),
  );
  expect(addPicks).toHaveBeenCalledWith([], 'shelf');
  await act(() =>
    useLibrary.setState({ books: [{ id: 'p', pick: true } as never] }),
  );
  expect(screen.queryByText('Add Stoddle picks')).toBeNull();
  expect(screen.getByText('Remove Stoddle picks')).toBeTruthy();
  await act(() => useLibrary.setState({ books: [] }));
});

test('Add Stoddle picks says where they go, and changes it before adding', async () => {
  const addPicks = jest.fn(async () => ({
    added: 1,
    already: 0,
    missingCovers: 0,
  }));
  useAppearance.setState({ internet: 'ask' });
  useLibrary.setState({ books: [], covers: {}, addPicks });
  await renderSettings();
  await press('Add Stoddle picks');
  expect(screen.getByText(/^Add \d+ Stoddle picks\?$/)).toBeTruthy();
  expect(screen.queryByText(/famous/i)).toBeNull();
  const own = screen.getByRole('radio', { name: 'On their own shelf' });
  const across = screen.getByRole('radio', { name: 'Across your shelves' });
  expect(own).toBeChecked();
  await act(() => fireEvent.press(across));
  expect(across).toBeChecked();
  expect(own).not.toBeChecked();
  expect(addPicks).not.toHaveBeenCalled();
  await act(() =>
    fireEvent.press(screen.getByRole('button', { name: 'Add them' })),
  );
  expect(addPicks).toHaveBeenCalledWith([], 'spread');
});

test('with internet lookups off there are no covers, so no picks: it says so', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  useAppearance.setState({ internet: 'never' });
  useLibrary.setState({ books: [] });
  await renderSettings();
  await press('Add Stoddle picks');
  expect(alert.mock.calls[0]![0]).toBe('Internet lookups are off');
  expect(screen.queryByRole('button', { name: 'Add them' })).toBeNull();
  useAppearance.setState({ internet: 'ask' });
  alert.mockRestore();
});

test("a row on top says what stands in sync's way, only while something does", async () => {
  useIdentity.setState({ meshStatus: 'running' });
  await renderSettings();
  expect(screen.queryByText('Bluetooth is off')).toBeNull();
  await act(async () =>
    useSyncHealth.setState({ access: 'allowed', bluetoothOn: false }),
  );
  await press('Bluetooth is off');
  expect(navigate).toHaveBeenLastCalledWith('Permissions');
  const tree = JSON.stringify(screen.toJSON());
  expect(tree.indexOf('Bluetooth is off')).toBeLessThan(tree.indexOf('"Ada"'));
});
