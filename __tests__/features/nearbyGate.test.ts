// SPDX-License-Identifier: AGPL-3.0-or-later
import { Alert, Platform } from 'react-native';
import type { AlertButton } from 'react-native';

import {
  ensureNearby,
  forgetShownProblems,
  showSyncProblem,
} from '../../src/features/nearbyGate';
import { useIdentity } from '../../src/stores/identity';
import { useSyncHealth } from '../../src/stores/syncHealth';

let alert: jest.SpyInstance;
const realFix = useSyncHealth.getState().fix;
const buttons = (): AlertButton[] => alert.mock.calls.at(-1)[2];
const press = (label: string) =>
  buttons().find(b => b.text === label)!.onPress!();

beforeEach(() => {
  forgetShownProblems();
  useSyncHealth.getState().reset();
  useSyncHealth.setState({ fix: realFix });
  useIdentity.setState({ meshStatus: 'running' });
  jest.replaceProperty(Platform, 'OS', 'android');
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const bluetoothOff = () =>
  useSyncHealth.setState({ access: 'allowed', bluetoothOn: false });

test('with nothing in the way, the action goes on without a dialog', async () => {
  useSyncHealth.setState({ access: 'allowed', bluetoothOn: true });
  await expect(ensureNearby()).resolves.toBe(true);
  expect(alert).not.toHaveBeenCalled();
});

test('with sync paused by the reader (idle), there is no dialog', async () => {
  useIdentity.setState({ meshStatus: 'idle' });
  await expect(ensureNearby()).resolves.toBe(true);
  expect(alert).not.toHaveBeenCalled();
});

test('Bluetooth off: the phone alert offers Turn On; Not Now stops an in-person action', async () => {
  bluetoothOff();
  const going = ensureNearby();
  await Promise.resolve();
  await Promise.resolve();
  expect(alert.mock.calls[0][0]).toBe('Bluetooth is off');
  expect(buttons().map(b => b.text)).toEqual(['Not now', 'Turn on']);
  press('Not now');
  await expect(going).resolves.toBe(false);
});

test('Turn On runs the fix, and the action goes on once nothing is in the way', async () => {
  bluetoothOff();
  const fix = jest.fn(async () => {
    useSyncHealth.setState({ bluetoothOn: true });
  });
  useSyncHealth.setState({ fix });
  const going = ensureNearby();
  await Promise.resolve();
  await Promise.resolve();
  press('Turn on');
  await expect(going).resolves.toBe(true);
  expect(fix).toHaveBeenCalled();
});

test('a message goes on whatever is answered, and each problem shows once per visit', async () => {
  bluetoothOff();
  const first = ensureNearby({ queued: true });
  await Promise.resolve();
  await Promise.resolve();
  press('Not now');
  await expect(first).resolves.toBe(true);
  await expect(ensureNearby({ queued: true })).resolves.toBe(true);
  expect(alert).toHaveBeenCalledTimes(1);
});

test('on iOS, Bluetooth off has only OK: no app can turn it on', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  bluetoothOff();
  const shown = showSyncProblem('bluetooth_off');
  expect(buttons().map(b => b.text)).toEqual(['OK']);
  press('OK');
  await expect(shown).resolves.toBe(false);
});

test('access refused points to Settings', () => {
  showSyncProblem('access_blocked');
  expect(alert.mock.calls[0][0]).toBe("Stoddle can't use Bluetooth");
  expect(buttons().map(b => b.text)).toEqual(['Not now', 'Open Settings']);
});
