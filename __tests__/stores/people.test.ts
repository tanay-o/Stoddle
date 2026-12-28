// SPDX-License-Identifier: AGPL-3.0-or-later
import { listBloom } from '../../src/data/bloom';
import { kvGet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { NEAR_THROTTLE_MS } from '../../src/domain/people';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import {
  KV_REMEMBER_NEARBY,
  attachPeople,
  noteMember,
  noteNear,
  usePeople,
} from '../../src/stores/people';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let me: FakeMeshService;

const people = () => usePeople.getState().people;
const find = (address: string) => people().find(p => p.address === address);
const settle = async () => {
  for (let i = 0; i < 5; i++) await new Promise<void>(r => setImmediate(r));
  await usePeople.getState().refresh();
};

beforeEach(async () => {
  db = await migratedMemoryDb();
  me = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh: me, db: Promise.resolve(db) });
  usePeople.getState().reset();
  attachPeople();
  await me.startSync();
  await settle();
});

test('a phone seen nearby is kept with no name, and written at most every five minutes', async () => {
  me.emit({ type: 'neighbor_seen', address: 'off1stranger' });
  me.emit({ type: 'neighbor_seen', address: 'off1stranger' });
  await settle();
  expect(find('off1stranger')).toMatchObject({ name: null, nearCount: 1 });
  const first = find('off1stranger')!.lastNear!;
  await noteNear('off1stranger', first + NEAR_THROTTLE_MS);
  await settle();
  expect(find('off1stranger')).toMatchObject({
    nearCount: 2,
    lastNear: first + NEAR_THROTTLE_MS,
  });
});

test('messages and connection requests bring names and times; this phone is never listed', async () => {
  me.emit({
    type: 'chat_received',
    messageId: 'm1',
    circle: 'c1',
    sender: 'off1ada',
    body: 'hi',
    ts: 5000,
    lamport: null,
  });
  me.emit({
    type: 'connection_request',
    from: 'off1ada',
    name: '  Ada ',
    initialMessage: null,
  });
  me.emit({ type: 'neighbor_seen', address: 'off1me' });
  await settle();
  expect(find('off1ada')).toMatchObject({ name: 'Ada', lastMessage: 5000 });
  expect(find('off1me')).toBeUndefined();
});

test('a circle member is kept before their name syncs, and named once it does', async () => {
  const address = 'off1bob0000000000000000';
  await noteMember(address, 'off1bob0…0000');
  await settle();
  expect(find(address)).toMatchObject({ name: null });
  await noteMember(address, 'Bob');
  await settle();
  expect(find(address)).toMatchObject({ name: 'Bob' });
  // A name never goes back to none.
  await noteMember(address, 'off1bob0…0000');
  await settle();
  expect(find(address)?.name).toBe('Bob');
});

test('with Remember people nearby off, nearby phones are not written down', async () => {
  await usePeople.getState().setRememberNearby(false);
  expect(await kvGet(db, KV_REMEMBER_NEARBY)).toBe('0');
  me.emit({ type: 'neighbor_seen', address: 'off1stranger' });
  await settle();
  expect(find('off1stranger')).toBeUndefined();
  expect(usePeople.getState().rememberNearby).toBe(false);
});

test('clearing nearby history drops strangers and keeps the people you know', async () => {
  await noteNear('off1stranger', 1000);
  await noteNear('off1ada', 1000);
  await noteMember('off1ada', 'Ada');
  await settle();
  await usePeople.getState().clearNearby();
  expect(find('off1stranger')).toBeUndefined();
  expect(find('off1ada')).toMatchObject({
    name: 'Ada',
    lastNear: null,
    nearCount: 0,
  });
});

test('forgetting a person removes only them', async () => {
  await noteMember('off1ada', 'Ada');
  await noteMember('off1bob', 'Bob');
  await db.execute(
    "INSERT INTO messages (id, room_id, sender, text, page, ts, status) VALUES ('m1', 'c1', 'off1ada', 'hi', 0, 1, 'sent')",
  );
  await settle();
  await usePeople.getState().forget('off1ada');
  expect(people().map(p => p.address)).toEqual(['off1bob']);
  const { rows } = await db.execute('SELECT * FROM messages');
  expect(rows).toHaveLength(1);
});

test("a member's look and About are stored with their name and update later", async () => {
  const address = 'off1bob0000000000000000';
  await noteMember(address, 'Bob', Date.now(), {
    look: { symbol: 'moon', colour: 'plum' },
    about: 'Night owl',
  });
  await settle();
  expect(find(address)).toMatchObject({
    name: 'Bob',
    look: { symbol: 'moon', colour: 'plum' },
    about: 'Night owl',
  });
  await noteMember(address, 'Bob', Date.now(), {
    look: { symbol: null, colour: null },
    about: '',
  });
  await settle();
  expect(find(address)).toMatchObject({
    look: { symbol: null, colour: null },
    about: '',
  });
});

test('a person with no profile yet has no look and an empty About', async () => {
  await noteNear('off1ada', 1000);
  await settle();
  expect(find('off1ada')).toMatchObject({
    look: { symbol: null, colour: null },
    about: '',
  });
});

test('someone new nearby pays 2 Bloom once; seeing them again pays nothing', async () => {
  await noteNear('off1new', 1000);
  await usePeople.getState().refresh();
  await noteNear('off1new', 1000 + NEAR_THROTTLE_MS);
  const nearby = (await listBloom(db)).filter(r => r.kind === 'nearby');
  expect(nearby).toEqual([
    expect.objectContaining({ key: 'nearby:off1new', amount: 2 }),
  ]);
});
