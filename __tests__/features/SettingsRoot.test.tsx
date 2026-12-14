// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { SETTINGS_INDEX } from '../../src/domain/settingsSearch';
import { SettingsScreen } from '../../src/features/me/SettingsScreen';
import { useIdentity } from '../../src/stores/identity';
import { useSyncHealth } from '../../src/stores/syncHealth';

jest.mock('../../src/stores/demo', () => ({
  demoAdded: jest.fn(async () => false),
  addDemoCircles: jest.fn(async () => {}),
  demoMessagesAdded: jest.fn(async () => false),
  addDemoMessages: jest.fn(async () => {}),
  demoNotificationsAdded: jest.fn(async () => false),
  addDemoNotifications: jest.fn(async () => true),
}));
jest.mock('../../src/stores/notifyPermission', () => ({
  askToNotify: jest.fn(async () => {}),
}));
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

test('the demo can be added from any build', async () => {
  await renderSettings();
  expect(screen.getByText('Add demo circles and books')).toBeTruthy();
});

test('shows Add demo messages when the demo is in but messages are not', async () => {
  const demo = require('../../src/stores/demo');
  demo.demoAdded.mockResolvedValueOnce(true);
  await renderSettings();
  expect(screen.queryByText('Add demo circles and books')).toBeNull();
  await press('Add demo messages');
  expect(demo.addDemoMessages).toHaveBeenCalled();
});

test('then Add demo notifications, which asks permission first', async () => {
  const demo = require('../../src/stores/demo');
  const { askToNotify } = require('../../src/stores/notifyPermission');
  demo.demoAdded.mockResolvedValueOnce(true);
  demo.demoMessagesAdded.mockResolvedValueOnce(true);
  await renderSettings();
  await press('Add demo notifications');
  expect(askToNotify).toHaveBeenCalled();
  expect(demo.addDemoNotifications).toHaveBeenCalled();
  expect(screen.queryByText('Add demo notifications')).toBeNull();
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
