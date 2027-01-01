// SPDX-License-Identifier: AGPL-3.0-or-later
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import { mirrorGet } from '../../src/data/circleMirror';
import { removeCircle } from '../../src/data/circles';
import type { Db } from '../../src/data/schema';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { MeshError } from '../../src/mesh/MeshError';
import type { MeshService } from '../../src/mesh/MeshService';
import { attachCircle, useCircle } from '../../src/stores/circle';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { useIdentity } from '../../src/stores/identity';
import { mirrored } from '../../src/stores/mirroredMesh';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

// No test here may reach a library on the internet.
beforeEach(() =>
  setBookLookup({ online: async () => false } as unknown as BookLookup),
);

const settle = () =>
  new Promise<void>(resolve => setImmediate(() => resolve()));
const flushAll = async () => {
  for (let i = 0; i < 12; i++) await settle();
};

const READS = new Set(['circleInfo', 'roles', 'listDocs', 'docJson', 'mapGet']);

/**
 * The fake reads its docs while stopped; the SDK doesn't (its store opens in `start()`). This one
 * behaves as the SDK does with Bluetooth off: every read throws, and it isn't running.
 */
function sdkLike(fake: FakeMeshService) {
  const state = { off: false, error: new MeshError('SESSION_NOT_READY', 'The mesh is not running') };
  const mesh = new Proxy(fake, {
    get(target, prop, receiver) {
      if (prop === 'isRunning') return async () => !state.off;
      const value: unknown = Reflect.get(target, prop, receiver);
      if (typeof value !== 'function') return value;
      if (typeof prop === 'string' && READS.has(prop))
        return (...args: unknown[]) =>
          state.off
            ? Promise.reject(state.error)
            : (value as (...a: unknown[]) => unknown).apply(target, args);
      return value.bind(target);
    },
  }) as MeshService;
  return { mesh, state };
}

let db: Db;
let fake: FakeMeshService;
let sdk: ReturnType<typeof sdkLike>;
let mesh: MeshService;

beforeEach(async () => {
  db = await migratedMemoryDb();
  const network = new FakeMeshNetwork();
  fake = network.createDevice('off1me');
  sdk = sdkLike(fake);
  mesh = mirrored(sdk.mesh, Promise.resolve(db));
  configureServices({ mesh, db: Promise.resolve(db) });
  attachCircles();
  attachCircle();
  useCircles.setState({ circles: [], activeCircleId: null });
  useIdentity.setState({
    name: 'Ada',
    about: '',
    picture: 'initials',
    symbol: null,
    colour: null,
  });
  await fake.startSync();
});

async function createdCircle(): Promise<string> {
  const result = await useCircles.getState().createCircle({
    name: 'Sunday Readers',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    startDate: '2026-11-01',
    targetFinish: '2026-12-31',
  });
  if (!result.ok) throw new Error('create failed');
  await flushAll();
  return result.id;
}

test('a read while the mesh runs is kept, and returned once it stops', async () => {
  const id = await createdCircle();
  const info = await mesh.circleInfo(id);
  await flushAll();
  sdk.state.off = true;
  expect(await mesh.circleInfo(id)).toEqual(info);
  expect(await mesh.roles(id)).toEqual({ off1me: 'admin' });
});

test('with nothing kept, a read while off fails as before', async () => {
  sdk.state.off = true;
  await expect(mesh.docJson('nowhere', 'room')).rejects.toBe(sdk.state.error);
});

test('while the mesh runs, its errors pass through and nothing old is shown', async () => {
  const id = await createdCircle();
  await mesh.docJson(id, 'room');
  await flushAll();
  const error = new MeshError('UNKNOWN', 'boom');
  jest.spyOn(fake, 'docJson').mockRejectedValueOnce(error);
  await expect(mesh.docJson(id, 'room')).rejects.toBe(error);
});

test('the circle list and the circle keep their book while the mesh is off', async () => {
  const id = await createdCircle();
  useCircles.setState({ activeCircleId: id });
  await useCircle.getState().load(id);
  await flushAll();
  expect(useCircle.getState().book?.title).toBe('Dune');

  sdk.state.off = true;
  useCircle.setState({ circleId: null, book: null, books: [], members: [] });
  await useCircles.getState().refresh();
  expect(useCircles.getState().circles[0]?.books[0]?.title).toBe('Dune');
  await useCircle.getState().load(id);
  expect(useCircle.getState().book?.title).toBe('Dune');
  expect(useCircle.getState().name).toBe('Sunday Readers');
  expect(useCircle.getState().members.map(m => m.address)).toEqual(['off1me']);
});

test('leaving a circle forgets its copy', async () => {
  const id = await createdCircle();
  await mesh.circleInfo(id);
  await flushAll();
  expect(await mirrorGet(db, id, 'info', '')).not.toBeNull();
  await removeCircle(db, id);
  expect(await mirrorGet(db, id, 'info', '')).toBeNull();
});
