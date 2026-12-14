// SPDX-License-Identifier: AGPL-3.0-or-later
import { Appearance } from 'react-native';

import { kvGet, kvSet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { NEW_MEMORY, walkthroughById } from '../../src/domain/walkthroughs';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { resetSettings } from '../../src/stores/resetSettings';
import { configureServices } from '../../src/stores/services';
import { KV_WALKTHROUGHS, useWalkthroughs } from '../../src/stores/walkthroughs';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const tz = 'Asia/Kolkata';
const now = Date.UTC(2026, 11, 3, 6);
const day = 86_400_000;
let db: Db;

const store = () => useWalkthroughs.getState();

async function saved() {
  return JSON.parse((await kvGet(db, KV_WALKTHROUGHS)) ?? 'null');
}

async function finishActive() {
  const id = store().active;
  if (id === null) throw new Error('nothing active');
  for (let i = 0; i < walkthroughById(id).steps.length; i++) await store().next();
}

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  store().forget();
  useWalkthroughs.setState({ loaded: false });
});

test('load on a new phone gives NEW_MEMORY plus today', async () => {
  await store().load(now, tz);
  expect(store()).toMatchObject({ ...NEW_MEMORY, days: ['2026-12-03'], loaded: true });
});

test('nothing starts before the memory is loaded', () => {
  store().visit('LogHome', false);
  expect(store().active).toBeNull();
});

test('visit LogHome starts basics at step 0', async () => {
  await store().load(now, tz);
  store().visit('LogHome', false);
  expect(store()).toMatchObject({ active: 'basics', step: 0, replaying: false });
});

test('next through every step marks basics seen and saves it', async () => {
  await store().load(now, tz);
  store().visit('LogHome', false);
  await store().next();
  expect(store().step).toBe(1);
  await finishActive();
  expect(store().active).toBeNull();
  expect((await saved()).seen).toContain('basics');
});

test('skip ends only this one', async () => {
  await store().load(now, tz);
  store().visit('LogHome', false);
  await store().skip();
  expect(store().seen).toEqual(['basics']);
  store().leave('LogHome');
  store().visit('CirclesList', false);
  expect(store().active).toBe('circles');
});

test('stopAll turns tips off and nothing else starts', async () => {
  await store().load(now, tz);
  store().visit('LogHome', false);
  await store().stopAll();
  expect(store().showTips).toBe(false);
  expect((await saved()).showTips).toBe(false);
  store().visit('CirclesList', false);
  expect(store().active).toBeNull();
});

test('replay works with tips off and marks seen at the end', async () => {
  await store().load(now, tz);
  await store().setShowTips(false);
  store().replay('events');
  expect(store()).toMatchObject({ active: 'events', step: 0, replaying: true });
  await finishActive();
  expect(store()).toMatchObject({ active: null, replaying: false });
  expect(store().seen).toContain('events');
});

test('three reached milestones start one per visit', async () => {
  await kvSet(
    db,
    KV_WALKTHROUGHS,
    JSON.stringify({ ...NEW_MEMORY, seen: ['basics'] }),
  );
  await store().load(now, tz);
  await store().reach('firstBook');
  await store().reach('firstBloom');
  await store().reach('gemHold');

  const started: (string | null)[] = [];
  for (let i = 0; i < 3; i++) {
    store().visit('LogHome', false);
    started.push(store().active);
    await finishActive();
    // Still the same visit: nothing chains on.
    store().visit('LogHome', false);
    expect(store().active).toBeNull();
    store().leave('LogHome');
  }
  expect(started).toEqual(['firstBook', 'firstBloom', 'gemHold']);
});

test("the welcome Bloom before basics doesn't reach firstBloom", async () => {
  await store().load(now, tz);
  await store().reach('firstBloom');
  expect(store().reached).toEqual([]);
});

test('gemHold is reached on the third distinct day', async () => {
  await store().load(now, tz);
  await store().load(now + day, tz);
  expect(store().reached).toEqual([]);
  await store().load(now + 2 * day, tz);
  expect(store().reached).toEqual(['gemHold']);
  expect((await saved()).reached).toEqual(['gemHold']);
});

test('a blocked visit waits, then starts when called again unblocked', async () => {
  await store().load(now, tz);
  store().visit('LogHome', true);
  expect(store().active).toBeNull();
  store().visit('LogHome', false);
  expect(store().active).toBe('basics');
});

test('Reset settings turns tips on and keeps seen', async () => {
  await store().load(now, tz);
  store().visit('LogHome', false);
  await store().stopAll();
  await resetSettings();
  expect(store().showTips).toBe(true);
  expect(store().seen).toEqual(['basics']);
  expect(await saved()).toMatchObject({ showTips: true, seen: ['basics'] });
});

test('forget clears everything', async () => {
  await store().load(now, tz);
  store().visit('LogHome', false);
  await store().skip();
  store().forget();
  expect(store()).toMatchObject({ ...NEW_MEMORY, active: null });
  // After the new onboarding, basics plays again.
  useWalkthroughs.setState({ loaded: true });
  store().visit('LogHome', false);
  expect(store().active).toBe('basics');
});
