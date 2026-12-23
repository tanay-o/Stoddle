// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { SyncMistTone } from '../../src/domain/syncHealth';
import { MistCapsule } from '../../src/features/MistCapsule';
import { useIdentity } from '../../src/stores/identity';
import { useSyncHealth } from '../../src/stores/syncHealth';

const initialIdentity = useIdentity.getState();

const sync = (meshStatus: 'running' | 'failed', bluetoothOn: boolean) =>
  act(async () => {
    useIdentity.setState({ meshStatus });
    useSyncHealth.setState({ access: 'allowed', bluetoothOn });
  });

let alert: jest.SpyInstance;
beforeEach(() => {
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  alert.mockRestore();
  useIdentity.setState(initialIdentity, true);
  useSyncHealth.getState().reset();
});

const capsule = () => screen.queryByTestId('mist-capsule');
const show = (tone: SyncMistTone) => render(<MistCapsule tone={tone} />);

test('nothing with the usual mist', async () => {
  await sync('running', false);
  await show('normal');
  expect(capsule()).toBeNull();
});

test('on red it says why, and a tap opens the fix', async () => {
  await sync('running', false);
  await show('alarm');
  expect(screen.getByText('Bluetooth is off')).toBeTruthy();
  expect(capsule()).toHaveProp('accessibilityRole', 'button');
  await fireEvent.press(capsule()!);
  expect(alert).toHaveBeenCalledWith(
    'Bluetooth is off',
    expect.any(String),
    expect.any(Array),
    expect.anything(),
  );
});

test('on amber a tap offers to try again', async () => {
  await sync('failed', true);
  await show('struggle');
  expect(screen.getByText('Not looking for phones')).toBeTruthy();
  await fireEvent.press(capsule()!);
  expect(alert).toHaveBeenCalledWith(
    'Not looking for phones nearby',
    expect.any(String),
    expect.any(Array),
    expect.anything(),
  );
});

test('green says sync is back and takes no tap', async () => {
  await sync('running', true);
  await show('recovered');
  expect(screen.getByText('Back in sync')).toBeTruthy();
  expect(capsule()).toHaveProp('accessibilityRole', 'text');
  await fireEvent.press(capsule()!);
  expect(alert).not.toHaveBeenCalled();
});
