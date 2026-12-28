// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState } from 'react-native';
import type { AppStateStatus } from 'react-native';

import type { Db } from '../../src/data/schema';
import { emptyDraft } from '../../src/domain/profiles';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useIdentity } from '../../src/stores/identity';
import { attachListening } from '../../src/stores/listening';
import { useNotificationPrefs } from '../../src/stores/notificationPrefs';
import { useProfiles } from '../../src/stores/profiles';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise<void>(r => setImmediate(r));
};
const initialIdentity = useIdentity.getState();

let db: Db;
let mesh: FakeMeshService;
let change: (next: AppStateStatus) => void;
let start: jest.SpyInstance;
let stop: jest.SpyInstance;
let detach: () => void;

beforeEach(async () => {
  db = await migratedMemoryDb();
  mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useIdentity.setState(initialIdentity, true);
  useProfiles.getState().reset();
  useNotificationPrefs.getState().forget();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
    change = fn as typeof change;
    return { remove: jest.fn() } as never;
  });
  detach = attachListening();
  await useIdentity.getState().bootstrap();
  await useIdentity.getState().completeOnboarding(emptyDraft('Ana'));
  await useIdentity.getState().startSync();
  start = jest.spyOn(mesh, 'startSync');
  stop = jest.spyOn(mesh, 'stopSync');
});
afterEach(() => {
  detach();
  jest.restoreAllMocks();
});

const move = async (next: AppStateStatus) => {
  change(next);
  await settle();
};
const turnOff = () =>
  useNotificationPrefs.getState().set('listenInBackground', false);

test('with listening on, leaving the app leaves the mesh running', async () => {
  await move('background');
  expect(stop).not.toHaveBeenCalled();
});

test('with it off, the mesh stops on leaving and starts on coming back', async () => {
  await turnOff();
  await move('inactive');
  expect(stop).not.toHaveBeenCalled();
  await move('background');
  expect(stop).toHaveBeenCalledTimes(1);
  expect(useIdentity.getState().sync).toBe('off');
  await move('active');
  expect(start).toHaveBeenCalledTimes(1);
  expect(useIdentity.getState().sync).toBe('on');
});

test('leaving and coming straight back ends with the mesh running', async () => {
  await turnOff();
  change('background');
  change('active');
  await settle();
  expect(stop.mock.invocationCallOrder[0]).toBeLessThan(
    start.mock.invocationCallOrder[0]!,
  );
  expect(useIdentity.getState().sync).toBe('on');
});

test("Stop in Android's notification is Stop sync: it stays off, and the mesh opens again silently", async () => {
  await move('background');
  mesh.emit({ type: 'mesh_stopped', byReader: true });
  await settle();
  expect(useIdentity.getState()).toMatchObject({
    sync: 'off',
    meshStatus: 'running',
  });
  expect(useNotificationPrefs.getState().choices.listenInBackground).toBe(true);
  await move('active');
  expect(start).not.toHaveBeenCalled();
  expect(useIdentity.getState().sync).toBe('off');
});

test('sync that is off stays off, whatever the switch says', async () => {
  await useIdentity.getState().stopSync();
  await turnOff();
  await move('background');
  await move('active');
  expect(start).not.toHaveBeenCalled();
  expect(useIdentity.getState().sync).toBe('off');
});
