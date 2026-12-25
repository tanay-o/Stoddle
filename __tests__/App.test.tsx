// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import App from '../src/App';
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

  expect(
    await screen.findByText(
      'No account, no email. Your reading stays on your phone until you share it.',
    ),
  ).toBeTruthy();
  await fireEvent.press(screen.getByText('Get started'));

  await fireEvent.changeText(await screen.findByLabelText('Your name'), 'Ada');
  const last = (text: string) => screen.getAllByText(text).pop()!;
  await act(async () => {
    await fireEvent.press(last('Continue'));
  });
  // Look, Theme, Read style and Interests can each be skipped; Genres needs two (2026-12-16).
  for (const step of [
    'Pick a look.',
    'Pick a theme.',
    'What do you read?',
    'How do you read?',
    'Beyond books?',
  ]) {
    expect(await screen.findByText(step)).toBeTruthy();
    if (step === 'What do you read?') {
      expect(screen.queryByText('Skip')).toBeNull();
      await act(async () => {
        await fireEvent.press(screen.getByLabelText('Fantasy'));
      });
      await act(async () => {
        await fireEvent.press(screen.getByLabelText('Horror'));
      });
      await act(async () => {
        await fireEvent.press(last('Continue'));
      });
      continue;
    }
    await act(async () => {
      await fireEvent.press(last('Skip'));
    });
  }
  // The goals (1.2): one set, the rest skipped.
  await screen.findByText(/^How many books in/);
  await act(async () => {
    await fireEvent.press(last('Next'));
  });
  for (let i = 0; i < 3; i++)
    await act(async () => {
      await fireEvent.press(last('Skip this one'));
    });
  await act(async () => {
    await fireEvent.press(screen.getByLabelText('Done'));
  });
  expect(await screen.findByText('Who sees what.')).toBeTruthy();
  await act(async () => {
    await fireEvent.press(last('Continue'));
  });
  await screen.findByText('May Stoddle look books up online?');
  await act(async () => {
    await fireEvent.press(last('Continue'));
  });
  await screen.findByText('Your phone will ask for access');
  await act(async () => {
    await fireEvent.press(last('Continue'));
  });
  // Stoddle picks are offered last, and can wait.
  await screen.findByText('Start with books picked for you');
  await act(async () => {
    await fireEvent.press(last('Not now'));
  });
  expect(await screen.findByText("You're in.")).toBeTruthy();

  // The dial stands in for a tab bar: it opens on Log and offers the four gems a new phone has,
  // then Log's own gems.
  const dial = await screen.findByLabelText('Pages', {}, { timeout: 5000 });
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
});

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
