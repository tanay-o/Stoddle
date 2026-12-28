// SPDX-License-Identifier: AGPL-3.0-or-later
import { KV_DISPLAY_NAME, kvGet, kvSet } from '../../src/data/kv';
import { KV_CRASH_REPORT, useCrashReport } from '../../src/stores/crashReport';
import type { Db } from '../../src/data/schema';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { meshReady, useIdentity } from '../../src/stores/identity';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let mesh: FakeMeshService;

const initial = useIdentity.getState();
const state = () => useIdentity.getState();
const settle = () => new Promise<void>(resolve => setImmediate(() => resolve()));

beforeEach(async () => {
  db = await migratedMemoryDb();
  mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useIdentity.setState(initial, true);
});

test('first launch goes to onboarding without starting the mesh', async () => {
  await state().bootstrap();
  expect(state().phase).toBe('onboarding');
  expect(mesh.address()).toBeNull();
});

test('onboarding starts the mesh, waits for the address, then stores the name', async () => {
  await state().bootstrap();
  expect(state().onboardedThisLaunch).toBe(false);
  await expect(state().completeOnboarding('  Ada  ')).resolves.toBe(true);
  // The dial shows itself off only after onboarding, never on a normal launch.
  expect(state().onboardedThisLaunch).toBe(true);
  expect(state()).toMatchObject({ phase: 'ready', name: 'Ada', address: 'off1me', meshStatus: 'running' });
  expect(await kvGet(db, KV_DISPLAY_NAME)).toBe('Ada');
});

test('an invalid name changes nothing', async () => {
  await state().bootstrap();
  await expect(state().completeOnboarding('A')).resolves.toBe(false);
  expect(state().phase).toBe('onboarding');
  expect(mesh.address()).toBeNull();
});

test('second launch shows Home before the mesh is up', async () => {
  await kvSet(db, KV_DISPLAY_NAME, 'Ada');
  let release: (address: string) => void = () => {};
  jest.spyOn(mesh, 'start').mockImplementation(() => new Promise(resolve => (release = resolve)));

  await state().bootstrap();
  expect(state()).toMatchObject({ phase: 'ready', name: 'Ada', meshStatus: 'starting' });

  release('off1me');
  await settle();
  expect(state()).toMatchObject({ address: 'off1me', meshStatus: 'running' });
});

test('neither a launch nor setup turns the radios on or asks for Bluetooth', async () => {
  const startSync = jest.spyOn(mesh, 'startSync');
  await state().bootstrap();
  await state().completeOnboarding('Ada');
  expect(state()).toMatchObject({ meshStatus: 'running', sync: 'off' });
  useIdentity.setState(initial, true);
  await state().bootstrap();
  await settle();
  expect(state()).toMatchObject({ meshStatus: 'running', sync: 'off', address: 'off1me' });
  expect(startSync).not.toHaveBeenCalled();
  expect(mesh.radio).toBe(false);
});

describe('Start sync', () => {
  beforeEach(async () => {
    await state().bootstrap();
    await state().completeOnboarding('Ada');
  });

  test('turns the radios on, and Stop sync leaves the mesh open', async () => {
    await expect(state().startSync()).resolves.toBe(true);
    expect(state().sync).toBe('on');
    expect(mesh.radio).toBe(true);
    await state().stopSync();
    expect(state()).toMatchObject({ sync: 'off', meshStatus: 'running', address: 'off1me' });
    expect(mesh.radio).toBe(false);
  });

  test('two taps start it once', async () => {
    const start = jest.spyOn(mesh, 'startSync');
    await Promise.all([state().startSync(), state().startSync()]);
    expect(start).toHaveBeenCalledTimes(1);
  });

  test('Stop sync while it starts wins', async () => {
    const starting = state().startSync();
    await state().stopSync();
    await starting;
    expect(state().sync).toBe('off');
    expect(mesh.radio).toBe(false);
  });

  test('refused Bluetooth is told apart from a failure, and the mesh stays open', async () => {
    mesh.failNextSync('BLUETOOTH_DENIED');
    await expect(state().startSync()).resolves.toBe(false);
    expect(state()).toMatchObject({ sync: 'bluetooth_denied', meshStatus: 'running' });
    mesh.failNextSync();
    await expect(state().startSync()).resolves.toBe(false);
    expect(state().sync).toBe('failed');
  });

  test('it opens a mesh that had not opened', async () => {
    useIdentity.setState({ meshStatus: 'failed' });
    await expect(state().startSync()).resolves.toBe(true);
    expect(state()).toMatchObject({ meshStatus: 'running', sync: 'on' });
  });
});

test('a failed start still finishes onboarding', async () => {
  mesh.failNextStart('UNKNOWN');
  await state().bootstrap();
  await expect(state().completeOnboarding('Ada')).resolves.toBe(true);
  expect(state()).toMatchObject({ phase: 'ready', meshStatus: 'failed' });
});

test('reset wipes the mesh and storage and returns to onboarding', async () => {
  await state().bootstrap();
  await state().completeOnboarding('Ada');
  await kvSet(db, KV_CRASH_REPORT, 'a report');
  await useCrashReport.getState().load();
  await state().reset();
  expect(await kvGet(db, KV_CRASH_REPORT)).toBeNull();
  expect(useCrashReport.getState().report).toBeNull();
  expect(state()).toMatchObject({ phase: 'onboarding', name: null, address: null, meshStatus: 'idle' });
  expect(await kvGet(db, KV_DISPLAY_NAME)).toBeNull();
  expect(mesh.address()).toBeNull();
});

describe('meshReady', () => {
  test('resolves at once when sync is not starting', async () => {
    await expect(meshReady()).resolves.toBeUndefined();
    useIdentity.setState({ meshStatus: 'running' });
    await expect(meshReady()).resolves.toBeUndefined();
  });

  test('waits while sync starts, then lets the action go on', async () => {
    useIdentity.setState({ meshStatus: 'starting' });
    let done = false;
    const waiting = meshReady().then(() => {
      done = true;
    });
    await settle();
    expect(done).toBe(false);

    useIdentity.setState({ meshStatus: 'running' });
    await waiting;
    expect(done).toBe(true);
  });

  test('a failed start also ends the wait, so the action can report it', async () => {
    useIdentity.setState({ meshStatus: 'starting' });
    const waiting = meshReady();
    useIdentity.setState({ meshStatus: 'failed' });
    await expect(waiting).resolves.toBeUndefined();
  });
});
