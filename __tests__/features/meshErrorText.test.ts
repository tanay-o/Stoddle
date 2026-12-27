// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  meshErrorText,
  SYNC_NOT_RUNNING,
} from '../../src/features/meshErrorText';
import { MeshError } from '../../src/mesh/MeshError';
import { useIdentity } from '../../src/stores/identity';
import { useSyncHealth } from '../../src/stores/syncHealth';

beforeEach(() => useSyncHealth.getState().reset());

const notReady = new MeshError('SESSION_NOT_READY', 'no session');

test('with sync running, a missing session is about the other phone', () => {
  useIdentity.setState({ sync: 'on' });
  expect(meshErrorText(notReady)).toMatch(/haven't found each other yet/);
});

test('with sync down, it says sync is not running instead', () => {
  useIdentity.setState({ sync: 'failed' });
  expect(meshErrorText(notReady)).toBe(SYNC_NOT_RUNNING);
});

test('the messages never say please', () => {
  useIdentity.setState({ sync: 'on' });
  expect(meshErrorText(new MeshError('UNKNOWN', 'x'))).toBe(
    "That didn't work. Try again.",
  );
});

test('other errors keep their own text whatever sync is doing', () => {
  useIdentity.setState({ sync: 'failed' });
  expect(meshErrorText(new MeshError('NOT_ADMIN', 'x'))).toBe(
    'Only an admin of this circle can do that.',
  );
});

test('with Bluetooth off, a missing session says to turn it on', () => {
  useIdentity.setState({ sync: 'on' });
  useSyncHealth.setState({ access: 'allowed', bluetoothOn: false });
  expect(meshErrorText(notReady)).toBe(
    'Bluetooth is off. Turn it on, then try again.',
  );
});

test('with access off, it points to Settings', () => {
  useIdentity.setState({ sync: 'bluetooth_denied' });
  useSyncHealth.setState({ access: 'blocked' });
  expect(meshErrorText(new MeshError('BLUETOOTH_DENIED', 'x'))).toMatch(
    /Allow Bluetooth for Stoddle in Settings/,
  );
});
