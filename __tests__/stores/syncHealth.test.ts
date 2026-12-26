// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState, Linking, Platform } from 'react-native';
import type { AppStateStatus } from 'react-native';

import { emptyDraft } from '../../src/domain/profiles';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import {
  checkPermissions,
  requestPermission,
} from '../../src/mesh/permissions';
import type { PermissionStatus } from '../../src/mesh/permissions';
import { useIdentity } from '../../src/stores/identity';
import { useProfiles } from '../../src/stores/profiles';
import { configureServices } from '../../src/stores/services';
import {
  CHECK_MS,
  RADIO_MS,
  attachSyncHealth,
  currentSyncProblem,
  useSyncHealth,
} from '../../src/stores/syncHealth';
import { migratedMemoryDb } from '../../test-support/memoryDb';

jest.mock('../../src/mesh/permissions', () => ({
  checkPermissions: jest.fn(),
  requestPermission: jest.fn(),
}));

const check = jest.mocked(checkPermissions);
const request = jest.mocked(requestPermission);
const allowed: PermissionStatus = {
  bluetooth: 'allowed',
  nearbyWifi: 'allowed',
  camera: 'allowed',
};
const initialIdentity = useIdentity.getState();
const identity = () => useIdentity.getState();

let mesh: FakeMeshService;
let change: (next: AppStateStatus) => void;
let detach: () => void;
let start: jest.SpyInstance;

const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
  await jest.advanceTimersByTimeAsync(0);
};
const move = async (next: AppStateStatus) => {
  change(next);
  await settle();
};

beforeEach(async () => {
  jest.useFakeTimers();
  const db = await migratedMemoryDb();
  mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useIdentity.setState(initialIdentity, true);
  useProfiles.getState().reset();
  useSyncHealth.getState().reset();
  check.mockReset().mockResolvedValue(allowed);
  request.mockReset().mockResolvedValue('allowed');
  (AppState as { currentState: string }).currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
    change = fn as typeof change;
    return { remove: jest.fn() } as never;
  });
  await identity().bootstrap();
  await identity().completeOnboarding(emptyDraft('Ana'));
  start = jest.spyOn(mesh, 'start');
  detach = attachSyncHealth();
  await settle();
});

afterEach(() => {
  detach();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('running with Bluetooth on and allowed has no problem', () => {
  expect(identity().meshStatus).toBe('running');
  expect(useSyncHealth.getState()).toMatchObject({
    access: 'allowed',
    bluetoothOn: true,
  });
  expect(currentSyncProblem()).toBeNull();
});

test('Bluetooth switched off shows at once when the phone reports it', async () => {
  mesh.setBluetooth(false);
  await settle();
  expect(currentSyncProblem()).toBe('bluetooth_off');
  mesh.setBluetooth(true);
  await settle();
  expect(currentSyncProblem()).toBeNull();
});

test('Bluetooth switched off or on is found within two seconds (Android says nothing)', async () => {
  mesh.bluetooth = false;
  await jest.advanceTimersByTimeAsync(RADIO_MS);
  await settle();
  expect(currentSyncProblem()).toBe('bluetooth_off');
  mesh.bluetooth = true;
  await jest.advanceTimersByTimeAsync(RADIO_MS);
  await settle();
  expect(currentSyncProblem()).toBeNull();
});

test('access allowed in Settings starts sync on return, without a tap', async () => {
  useIdentity.setState({ meshStatus: 'bluetooth_denied' });
  check.mockResolvedValue({ ...allowed, bluetooth: 'blocked' });
  await move('active');
  expect(currentSyncProblem()).toBe('access_blocked');
  expect(start).not.toHaveBeenCalled();

  check.mockResolvedValue(allowed);
  await move('background');
  await move('active');
  expect(start).toHaveBeenCalledTimes(1);
  expect(identity().meshStatus).toBe('running');
});

test('a failed start is tried again, waiting longer each time, until it runs', async () => {
  mesh.failNextStart();
  await identity().startMesh();
  expect(identity().meshStatus).toBe('failed');
  start.mockClear();

  mesh.failNextStart();
  await jest.advanceTimersByTimeAsync(1_999);
  expect(start).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  await settle();
  expect(start).toHaveBeenCalledTimes(1);
  expect(identity().meshStatus).toBe('failed');

  await jest.advanceTimersByTimeAsync(4_999);
  expect(start).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(1);
  await settle();
  expect(start).toHaveBeenCalledTimes(2);
  expect(identity().meshStatus).toBe('running');
  expect(useSyncHealth.getState().attempt).toBe(0);
});

test('a mesh that stopped by itself is noticed and started again', async () => {
  mesh.stall();
  await jest.advanceTimersByTimeAsync(CHECK_MS);
  await settle();
  expect(start).toHaveBeenCalledTimes(1);
  expect(identity().meshStatus).toBe('running');
  await expect(mesh.isRunning()).resolves.toBe(true);
});

test('a mesh that keeps stopping is started again less and less often', async () => {
  for (let i = 0; i < 60; i++) {
    if (identity().meshStatus === 'running') mesh.stall();
    await jest.advanceTimersByTimeAsync(CHECK_MS);
    await settle();
  }
  // Ten minutes: every check would have been 60 starts.
  expect(start.mock.calls.length).toBeLessThan(16);
  expect(start.mock.calls.length).toBeGreaterThan(5);
});

test('a mesh the reader paused (idle) is left alone', async () => {
  await mesh.stop();
  useIdentity.setState({ meshStatus: 'idle' });
  await jest.advanceTimersByTimeAsync(CHECK_MS * 3);
  expect(start).not.toHaveBeenCalled();
  expect(currentSyncProblem()).toBeNull();
});

test('nothing is checked or restarted in the background', async () => {
  await move('background');
  check.mockClear();
  mesh.stall();
  await jest.advanceTimersByTimeAsync(CHECK_MS * 3);
  expect(check).not.toHaveBeenCalled();
  expect(start).not.toHaveBeenCalled();
});

describe('fix', () => {
  test('Bluetooth off on Android turns it on', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    mesh.setBluetooth(false);
    await settle();
    const turnOn = jest.spyOn(mesh, 'turnOnBluetooth');
    await useSyncHealth.getState().fix();
    expect(turnOn).toHaveBeenCalled();
    expect(currentSyncProblem()).toBeNull();
  });

  test('access that can still be asked shows the prompt, then starts sync', async () => {
    useIdentity.setState({ meshStatus: 'bluetooth_denied' });
    useSyncHealth.setState({ access: 'askable' });
    check.mockResolvedValue(allowed);
    await useSyncHealth.getState().fix();
    expect(request).toHaveBeenCalledWith('bluetooth');
    expect(identity().meshStatus).toBe('running');
  });

  test('blocked access opens the phone Settings', async () => {
    const open = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined);
    useIdentity.setState({ meshStatus: 'bluetooth_denied' });
    useSyncHealth.setState({ access: 'blocked' });
    await useSyncHealth.getState().fix();
    expect(open).toHaveBeenCalled();
  });

  test('sync not running tries again', async () => {
    useIdentity.setState({ meshStatus: 'failed' });
    await useSyncHealth.getState().fix();
    expect(start).toHaveBeenCalled();
    expect(identity().meshStatus).toBe('running');
  });
});

test('restart stops and starts sync, without the check taking it for a crash', async () => {
  const stop = jest.spyOn(mesh, 'stop');
  await expect(useSyncHealth.getState().restart()).resolves.toBe(true);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(start).toHaveBeenCalledTimes(1);
  expect(identity().meshStatus).toBe('running');
});
