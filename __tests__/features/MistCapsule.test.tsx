// SPDX-License-Identifier: AGPL-3.0-or-later
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { SyncMistTone } from '../../src/domain/syncHealth';
import { MistCapsule } from '../../src/features/MistCapsule';
import { useIdentity } from '../../src/stores/identity';
import { useSyncHealth } from '../../src/stores/syncHealth';

const initialIdentity = useIdentity.getState();

const set = (now: 'off' | 'on' | 'failed', bluetoothOn: boolean) =>
  act(async () => {
    useIdentity.setState({ sync: now });
    useSyncHealth.setState({ access: 'allowed', bluetoothOn });
  });

const realFix = useSyncHealth.getState().fix;
let alert: jest.SpyInstance;
beforeEach(() => {
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  alert.mockRestore();
  useIdentity.setState(initialIdentity, true);
  useSyncHealth.getState().reset();
  useSyncHealth.setState({ fix: realFix });
});

const capsule = () => screen.queryByTestId('mist-capsule');
const show = (tone: SyncMistTone) => render(<MistCapsule tone={tone} />);

test('nothing with the usual mist', async () => {
  await set('on', false);
  await show('normal');
  expect(capsule()).toBeNull();
});

test('on red it says why, and a tap opens the fix', async () => {
  await set('on', false);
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
  await set('failed', true);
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
  await set('on', true);
  await show('recovered');
  expect(screen.getByText('Sync is on')).toBeTruthy();
  expect(capsule()).toHaveProp('accessibilityRole', 'text');
  await fireEvent.press(capsule()!);
  expect(alert).not.toHaveBeenCalled();
});

test('with sync off it says so, and a tap starts it without a question', async () => {
  const fix = jest.fn(async () => {});
  await set('off', true);
  await act(async () => useSyncHealth.setState({ fix }));
  await show('alarm');
  expect(screen.getByText('Sync is off. Tap to start')).toBeTruthy();
  await fireEvent.press(capsule()!);
  expect(fix).toHaveBeenCalledTimes(1);
  expect(alert).not.toHaveBeenCalled();
});
