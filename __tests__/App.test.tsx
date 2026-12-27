// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import App from '../src/App';
import { setBookLookup } from '../src/data/bookLookup';
import { useAppearance } from '../src/stores/appearance';
import { useIdentity } from '../src/stores/identity';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-device-info', () => ({
  isEmulatorSync: () => true,
  getPowerState: jest.fn(),
}));
jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
}));
jest.mock('react-native-qrcode-svg', () => 'QRCode');
jest.mock('react-native-vision-camera', () => ({
  Camera: 'Camera',
  useCameraDevice: () => undefined,
  isScannedCode: () => false,
  useObjectOutput: () => ({}),
  useCameraPermission: () => ({
    hasPermission: false,
    canRequestPermission: true,
    requestPermission: jest.fn(),
  }),
}));
jest.mock('react-native-permissions', () => ({
  PERMISSIONS: { ANDROID: {}, IOS: {} },
  RESULTS: {},
}));
jest.mock('@offline-protocol/mesh-sdk', () => ({
  OfflineProtocol: class {},
  DataStore: class {},
  ProtocolState: {},
  MessagePriority: { Low: 0, Medium: 1, High: 2, Critical: 3 },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../src/data/db', () => ({
  openDb: () => require('../test-support/memoryDb').migratedMemoryDb(),
}));

const initial = useIdentity.getState();

beforeEach(() => useIdentity.setState(initial, true));

test('a new phone walks through onboarding to Log, its first tab', async () => {
  await render(<App />);

  setBookLookup({ online: async () => false } as never);
  expect(
    await screen.findByText('Read near the people you read with.'),
  ).toBeTruthy();
  await fireEvent.press(screen.getByText('Get started'));
  const last = (text: string) => screen.getAllByText(text).pop()!;
  const press = (text: string) =>
    act(async () => {
      await fireEvent.press(last(text));
    });

  await fireEvent.changeText(await screen.findByLabelText('Your name'), 'Ada');
  await press('Next');
  // The picture: letters or an emoji, which, and its colour.
  await screen.findByText('Text or emoji?');
  await press('Next');
  await screen.findByText('Your letters.');
  await press('Next');
  await screen.findByText('Now a colour.');
  await press('Next');
  await screen.findByText('Pick a theme.');
  await press('Next');
  await screen.findByText('What do you read?');
  await press('Fantasy');
  await press('Horror');
  await press('Next');
  await screen.findByText('How do you read?');
  await press('Audio');
  await press('Next');
  await screen.findByText('In which languages?');
  await press('Next');
  await screen.findByText('Beyond books?');
  await press('Skip this one');
  await screen.findByText('May Stoddle look books up online?');
  await press('Next');
  await screen.findByText('This is what others see.');
  await press('Next');
  await screen.findByText('Who sees what?');
  await press('Next');
  // No camera here, and no book: neither holds the reader up.
  await screen.findByText("Pick up the book you're reading.");
  await press('No book here');
  // Offline: no picks, no waiting.
  expect(
    await screen.findByText("You're in.", {}, { timeout: 5000 }),
  ).toBeTruthy();

  // The dial stands in for a tab bar: it opens on Log and offers the four gems a new phone has,
  // then Log's own gems.
  const dial = await screen.findByLabelText('Pages', {}, { timeout: 9000 });
  // The Bloom earned so far may already be waiting on Shelf.
  expect(dial.props.accessibilityValue.text).toMatch(/^Shelf/);
  // From late December to January it also offers the goals, which Goals.test.tsx checks.
  const labels = dial.props.accessibilityActions
    .filter((action: { name: string }) => action.name !== 'goals')
    .map((action: { label?: string }) => action.label);
  expect(labels.filter(Boolean)).toEqual([
    'Show all pages',
    'Go to Shelf',
    'Go to Messages',
    'Go to Circles',
    'Go to Me',
    'Notifications',
    'Search',
    'Scan a book',
    'Add a book',
  ]);
  expect(await screen.findByText('Nothing on your shelf yet')).toBeTruthy();
}, 20_000);

test('the tabs wait for the saved settings, so the app opens on the tab you chose', async () => {
  // Your name has loaded; the saved settings have not yet.
  useAppearance.setState({ restored: false, openingTab: 'Log' });
  useIdentity.setState({
    phase: 'ready',
    name: 'Ada',
    address: 'off1simulator',
    bootstrap: async () => {},
  });
  await render(<App />);
  await act(async () => {
    useAppearance.setState({ restored: true, openingTab: 'Messages' });
  });

  const dial = await screen.findByLabelText('Pages', {}, { timeout: 5000 });
  expect(dial.props.accessibilityValue.text).toMatch(/^Messages/);
});
