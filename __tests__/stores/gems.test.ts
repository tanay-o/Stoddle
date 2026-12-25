// SPDX-License-Identifier: AGPL-3.0-or-later
import { listBloom } from '../../src/data/bloom';
import { kvGet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import { configureServices } from '../../src/stores/services';
import {
  KV_DIAL_GEMS,
  KV_GEMS_EARNED,
  gemFacts,
  useGems,
} from '../../src/stores/gems';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
const gems = () => useGems.getState();

beforeEach(async () => {
  db = await migratedMemoryDb();
  configureServices({
    mesh: new FakeMeshNetwork().createDevice('off1me'),
    db: Promise.resolve(db),
  });
  gems().forget();
  await gems().restore();
});

const circle = (members: string[], hosts: string[] = []) =>
  ({
    circleId: 'c',
    circleName: 'C',
    members: members.map(address => ({
      address,
      name: address,
      role: 'member',
    })),
    events: hosts.map((hostAddress, i) => ({
      id: `e${i}`,
      title: 'Meetup',
      place: 'Café',
      startsAt: 0,
      endsAt: 1,
      hostAddress,
    })),
    responses: {},
    myRole: 'admin',
  } as never);

test('facts: alone in your circles with your own meetups earns nothing', () => {
  expect(gemFacts({ a: circle(['off1me'], ['off1me']) }, 'off1me')).toEqual({
    inSharedCircle: false,
    meetupFromSomeoneElse: false,
  });
  expect(
    gemFacts({ a: circle(['off1me', 'off1bo']) }, 'off1me').inSharedCircle,
  ).toBe(true);
  expect(
    gemFacts({ a: circle(['off1me'], ['off1bo']) }, 'off1me')
      .meetupFromSomeoneElse,
  ).toBe(true);
});

test('a new phone has Shelf, Messages, Circles and Me, with nothing new to show', () => {
  expect(gems().earned).toEqual(['log', 'people', 'circles', 'me']);
  expect(gems().seen).toEqual(['log', 'people', 'circles', 'me']);
});

test('Events is earned, saved, and new until the intro has shown it', async () => {
  await gems().check({ inSharedCircle: true, meetupFromSomeoneElse: false });
  expect(gems().earned).toContain('events');
  expect(JSON.parse((await kvGet(db, KV_GEMS_EARNED)) ?? '[]')).toContain(
    'events',
  );
  expect(gems().seen).not.toContain('events');
  gems().markSeen();
  expect(gems().seen).toContain('events');

  // Leaving every circle keeps it, after a restart too.
  gems().forget();
  await gems().restore();
  await gems().check({ inSharedCircle: false, meetupFromSomeoneElse: false });
  expect(gems().earned).toContain('events');
});

test('hiding and moving are saved; Me cannot be hidden', async () => {
  await gems().setHidden('circles', true);
  await gems().setHidden('me', true);
  await gems().move('me', -1);
  expect(gems().prefs).toEqual({
    order: ['log', 'people', 'me', 'circles'],
    hidden: ['circles'],
  });
  expect(JSON.parse((await kvGet(db, KV_DIAL_GEMS)) ?? '{}')).toEqual(
    gems().prefs,
  );
});

test('arranging the dial pays 5 Bloom the first time only', async () => {
  await gems().move('log', 1);
  await gems().move('log', -1);
  await gems().setHidden('people', true);
  const dial = (await listBloom(db)).filter(r => r.kind === 'dial');
  expect(dial).toEqual([expect.objectContaining({ key: 'dial', amount: 5 })]);
});

test('a new gem pays 10 Bloom once', async () => {
  const facts = { inSharedCircle: true, meetupFromSomeoneElse: true };
  await gems().check(facts);
  await gems().check(facts);
  const paid = (await listBloom(db)).filter(r => r.kind === 'gem');
  expect(paid.length).toBeGreaterThan(0);
  expect(paid.every(r => r.amount === 10)).toBe(true);
  expect(new Set(paid.map(r => r.key)).size).toBe(paid.length);
});

test('putting the dial back clears your order and hidden gems, keeps what you earned, and pays nothing', async () => {
  await gems().check({ inSharedCircle: true, meetupFromSomeoneElse: false });
  useGems.setState({ prefs: { order: ['me', 'log'], hidden: ['circles'] } });
  const before = await listBloom(db);
  await gems().resetPrefs();
  expect(gems().prefs).toEqual({ order: [], hidden: [] });
  expect(gems().earned).toContain('events');
  expect(await listBloom(db)).toEqual(before);
  expect(JSON.parse((await kvGet(db, KV_DIAL_GEMS)) ?? '{}')).toEqual(gems().prefs);
});
