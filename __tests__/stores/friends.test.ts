// SPDX-License-Identifier: AGPL-3.0-or-later
import { listDirect } from '../../src/data/direct';
import { listFriends } from '../../src/data/friends';
import type { Db } from '../../src/data/schema';
import { DAY_MS, decodeFriendSignal, encodeFriendSignal } from '../../src/domain/friends';
import { emptyDraft } from '../../src/domain/profiles';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import {
  attachFriends,
  handleFriendSignal,
  persistIncomingDirect,
  useFriends,
} from '../../src/stores/friends';
import { useIdentity } from '../../src/stores/identity';
import { saveProfile } from '../../src/stores/profileSync';
import { useProfiles } from '../../src/stores/profiles';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let mesh: FakeMeshService;
let sent: Array<{ peer: string; body: string }>;
const friends = () => useFriends.getState();
const initialIdentity = useIdentity.getState();
const card = { name: 'Bo', handle: 'bo', genres: '["Poetry"]' };

beforeAll(() => attachFriends());

beforeEach(async () => {
  db = await migratedMemoryDb();
  mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useIdentity.setState(initialIdentity, true);
  useProfiles.getState().reset();
  friends().reset();
  await useIdentity.getState().bootstrap();
  await useIdentity.getState().completeOnboarding({ ...emptyDraft('Ana'), genres: ['Fantasy'] });
  sent = [];
  jest.spyOn(mesh, 'sendDirect').mockImplementation(async (peer, body) => {
    sent.push({ peer, body });
    return `id${sent.length}`;
  });
});

const lastSignal = () => decodeFriendSignal(sent[sent.length - 1].body);
const personal = () => useProfiles.getState().profiles[0].id;

test('ask stores a pending friend and sends my card', async () => {
  await friends().ask('off1bo', personal(), 7);
  expect(friends().stateOf('off1bo')).toBe('pending_out');
  const signal = lastSignal();
  expect(signal).toMatchObject({ t: 'ask', days: 7 });
  expect(signal && 'card' in signal && signal.card.genres).toBe('["Fantasy"]');
});

test('their yes makes the friendship active from when it arrived', async () => {
  await friends().ask('off1bo', personal(), 7);
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'yes', days: 7, card }, 1000);
  const [f] = await listFriends(db);
  expect(f).toMatchObject({ state: 'active', since: 1000, lapsesAt: 1000 + 7 * DAY_MS });
  expect(f.card?.genres).toEqual(['Poetry']);
});

test('a yes nobody asked for is ignored', async () => {
  await handleFriendSignal('off1x', { rc: 'friend', t: 'yes', days: 7, card }, 1000);
  expect(await listFriends(db)).toEqual([]);
});

test('an ask waits for me; accepting sends yes with the days they asked for', async () => {
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'ask', days: 30, card }, 500);
  expect(friends().stateOf('off1bo')).toBe('pending_in');
  await friends().accept('off1bo', personal());
  expect(friends().stateOf('off1bo')).toBe('active');
  expect(lastSignal()).toMatchObject({ t: 'yes', days: 30 });
});

test('when both ask, the friendship starts at once', async () => {
  await friends().ask('off1bo', personal(), 7);
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'ask', days: 30, card }, Date.now());
  expect(friends().stateOf('off1bo')).toBe('active');
  expect(lastSignal()).toMatchObject({ t: 'yes', days: 7 });
});

test('decline and end delete, and tell them', async () => {
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'ask', days: 30, card }, 500);
  await friends().decline('off1bo');
  expect(lastSignal()).toEqual({ rc: 'friend', t: 'no' });
  expect(await listFriends(db)).toEqual([]);

  await friends().ask('off1bo', personal(), 7);
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'end' }, 600);
  expect(await listFriends(db)).toEqual([]);
});

test('a card from a stranger is ignored; from a friend it is kept', async () => {
  await handleFriendSignal('off1x', { rc: 'friend', t: 'card', card }, 1);
  expect(await listFriends(db)).toEqual([]);
  await friends().ask('off1bo', personal(), 7);
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'card', card: { name: 'Bo B' } }, 2);
  expect((await listFriends(db))[0].card?.name).toBe('Bo B');
});

test('renew from them restarts the term; renew from me tells them', async () => {
  await friends().ask('off1bo', personal(), 1);
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'yes', days: 1, card }, 0);
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'renew', days: 30 }, 5 * DAY_MS);
  expect((await listFriends(db))[0]).toMatchObject({ days: 30, since: 5 * DAY_MS });
  await friends().renew('off1bo', 7);
  expect(lastSignal()).toEqual({ rc: 'friend', t: 'renew', days: 7 });
});

test('a lapsed friend shows as lapsed, and review counts due friends', async () => {
  await friends().ask('off1bo', personal(), 1);
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'yes', days: 1, card }, 0);
  await friends().load(2 * DAY_MS);
  expect(friends().stateOf('off1bo')).toBe('lapsed');

  await friends().ask('off1cy', personal(), 365);
  await handleFriendSignal('off1cy', { rc: 'friend', t: 'yes', days: 365, card }, 0);
  await friends().load(200 * DAY_MS);
  expect(friends().reviewDue).toBe(1);
  await friends().keep('off1cy', 200 * DAY_MS);
  expect(friends().reviewDue).toBe(0);
});

test('a changed profile sends its new card to the friends who know it', async () => {
  await friends().ask('off1bo', personal(), 7);
  await handleFriendSignal('off1bo', { rc: 'friend', t: 'yes', days: 7, card }, Date.now());
  await saveProfile(personal(), { genres: ['Poetry'] });
  const signal = lastSignal();
  expect(signal).toMatchObject({ t: 'card' });
  expect(signal && 'card' in signal && signal.card.genres).toBe('["Poetry"]');
});

test('a friend signal never becomes a chat message', async () => {
  const body = encodeFriendSignal({ rc: 'friend', t: 'ask', days: 7, card });
  const saved = await persistIncomingDirect({ messageId: 'm1', sender: 'off1bo', body, ts: 10 });
  expect(saved).toBe(false);
  expect(await listDirect(db, 'off1bo')).toEqual([]);
  expect(friends().stateOf('off1bo')).toBe('pending_in');

  const chat = await persistIncomingDirect({ messageId: 'm2', sender: 'off1bo', body: 'hi', ts: 11 });
  expect(chat).toBe(true);
  expect(await listDirect(db, 'off1bo')).toHaveLength(1);
});
