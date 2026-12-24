// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { NearbyFix, SyncLine } from '../../src/features/SyncLine';
import { useIdentity } from '../../src/stores/identity';
import { useSyncHealth } from '../../src/stores/syncHealth';

const realFix = useSyncHealth.getState().fix;
let alert: jest.SpyInstance;

beforeEach(() => {
  useSyncHealth.getState().reset();
  useSyncHealth.setState({ fix: realFix });
  useIdentity.setState({ meshStatus: 'running' });
  jest.replaceProperty(Platform, 'OS', 'android');
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

test('nothing shows while sync is fine', async () => {
  useSyncHealth.setState({ access: 'allowed', bluetoothOn: true });
  await render(<SyncLine />);
  expect(screen.toJSON()).toBeNull();
});

test('starting shows a quiet line', async () => {
  useIdentity.setState({ meshStatus: 'starting' });
  await render(<SyncLine />);
  expect(screen.getByText('Looking for phones nearby…')).toBeTruthy();
});

test('Bluetooth off shows a line that opens the dialog with the fix', async () => {
  useSyncHealth.setState({ access: 'allowed', bluetoothOn: false });
  await render(<SyncLine />);
  await act(() =>
    fireEvent.press(screen.getByText('Bluetooth is off. Tap to turn it on.')),
  );
  expect(alert.mock.calls[0][0]).toBe('Bluetooth is off');
});

test('access off and sync down have their own lines', async () => {
  useIdentity.setState({ meshStatus: 'bluetooth_denied' });
  useSyncHealth.setState({ access: 'blocked' });
  await render(<SyncLine />);
  expect(
    screen.getByText("Stoddle can't use Bluetooth yet. Tap to allow it."),
  ).toBeTruthy();
  await act(async () => {
    useIdentity.setState({ meshStatus: 'failed' });
    useSyncHealth.setState({ access: 'allowed', bluetoothOn: true });
  });
  expect(
    screen.getByText(
      "Your phone isn't looking for others right now. Tap to try again.",
    ),
  ).toBeTruthy();
});

test('NearbyFix offers the fix as a row, and runs it', async () => {
  const fix = jest.fn(async () => {});
  useSyncHealth.setState({ access: 'allowed', bluetoothOn: false, fix });
  await render(<NearbyFix />);
  await act(() => fireEvent.press(screen.getByText('Turn on')));
  expect(fix).toHaveBeenCalled();
});

test('NearbyFix shows nothing when there is no button to offer (iOS, Bluetooth off)', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  useSyncHealth.setState({ access: 'allowed', bluetoothOn: false });
  await render(<NearbyFix />);
  expect(screen.toJSON()).toBeNull();
});
