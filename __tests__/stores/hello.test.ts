// SPDX-License-Identifier: AGPL-3.0-or-later
import { setBlocked } from '../../src/data/direct';
import { kvSet } from '../../src/data/kv';
import type { Db } from '../../src/data/schema';
import { decodeHello, encodeHello } from '../../src/domain/hello';
import { emptyDraft } from '../../src/domain/profiles';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { useDirect } from '../../src/stores/direct';
import { useEvents } from '../../src/stores/events';
import { useFriends } from '../../src/stores/friends';
import {
  HELLO_AGAIN_MS,
  KV_VISIBLE_CHOSEN,
  KV_VISIBLE_NEARBY,
  attachHello,
  resetHelloForTests,
  sayHello,
  takeHello,
  useHello,
} from '../../src/stores/hello';
import { useIdentity } from '../../src/stores/identity';
import { useNearby } from '../../src/stores/nearby';
import { usePeople } from '../../src/stores/people';
import { useProfiles } from '../../src/stores/profiles';
import { resetSettings } from '../../src/stores/resetSettings';
import { KV_SYNC_NOTE, useSyncAsk } from '../../src/stores/syncAsk';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

let db: Db;
let mesh: FakeMeshService;
let sent: Array<{ peer: string; body: string }>;
const initialIdentity = useIdentity.getState();
const NOW = Date.now();

const hello = (name: string, at = Date.now()) =>
  encodeHello({ name, look: { symbol: null, colour: null }, at });
const incoming = (sender: string, body: string) => ({
  messageId: `m-${sender}-${body.length}`,
  sender,
  body,
  ts: Date.now(),
});

beforeEach(async () => {
  db = await migratedMemoryDb();
  mesh = new FakeMeshNetwork().createDevice('off1me');
  configureServices({ mesh, db: Promise.resolve(db) });
  useIdentity.setState(initialIdentity, true);
  useProfiles.getState().reset();
  useFriends.getState().reset();
  usePeople.getState().reset();
  useEvents.setState({ byCircle: {} });
  useDirect.setState({ blocked: [] });
  useNearby.setState({ present: [], lostAt: {} });
  resetHelloForTests();
  useSyncAsk.getState().forget();
  await useIdentity.getState().bootstrap();
  await useIdentity.getState().completeOnboarding(emptyDraft('Ana'));
  sent = [];
  jest.spyOn(mesh, 'sendDirect').mockImplementation(async (peer, body) => {
    sent.push({ peer, body });
    return `id${sent.length}`;
  });
});

test('off by default: nothing is sent, and hellos from others are dropped, not chat', async () => {
  expect(useHello.getState().visible).toBe(false);
  await sayHello('off1bo', NOW);
  expect(sent).toEqual([]);
  expect(await takeHello(incoming('off1bo', hello('Bo')))).toBe(true);
  await usePeople.getState().refresh();
  expect(usePeople.getState().people).toEqual([]);
});

test('a hello that waits an hour is no longer sent', async () => {
  await useHello.getState().setVisible(true);
  await sayHello('off1bo', NOW);
  expect(jest.mocked(mesh.sendDirect).mock.calls[0]![2]).toMatchObject({
    expiresAt: NOW + 60 * 60_000,
  });
});

test('on: a phone in range gets the profile name once per ten minutes', async () => {
  await useHello.getState().setVisible(true);
  await sayHello('off1bo', NOW);
  await sayHello('off1bo', NOW + 1000);
  expect(sent).toHaveLength(1);
  expect(sent[0].peer).toBe('off1bo');
  expect(decodeHello(sent[0].body, NOW)?.name).toBe('Ana');
  await sayHello('off1bo', NOW + 10 * 60_000);
  expect(sent).toHaveLength(2);
});

test('turning it on greets the phones already in range', async () => {
  useNearby.setState({ present: ['off1bo', 'off1cy'] });
  await useHello.getState().setVisible(true);
  expect(sent.map(s => s.peer)).toEqual(['off1bo', 'off1cy']);
});

test('no hello to friends, circle mates or blocked phones', async () => {
  await useHello.getState().setVisible(true);
  await useFriends
    .getState()
    .ask('off1fr', useProfiles.getState().profiles[0].id, 7);
  sent = [];
  useEvents.setState({
    byCircle: {
      c1: {
        circleId: 'c1',
        circleName: 'Dune',
        events: [],
        responses: {},
        members: [{ address: 'off1mate' } as never],
        myRole: 'member',
      },
    },
  });
  useDirect.setState({ blocked: ['off1bad'] });
  for (const a of ['off1fr', 'off1mate', 'off1bad']) await sayHello(a, NOW);
  expect(sent).toEqual([]);
});

test('on: a fresh hello names them in People; a stale one is ignored; off forgets them', async () => {
  await useHello.getState().setVisible(true);
  expect(await takeHello(incoming('off1bo', hello('Bo')))).toBe(true);
  expect(
    await takeHello(
      incoming('off1old', hello('Old', Date.now() - 2 * 3_600_000)),
    ),
  ).toBe(true);
  const names = () =>
    usePeople.getState().people.map(p => [p.address, p.nearbyName]);
  expect(names()).toEqual([['off1bo', 'Bo']]);
  await useHello.getState().setVisible(false);
  expect(names()).toEqual([['off1bo', null]]);
});

test('a blocked phone cannot name itself', async () => {
  await useHello.getState().setVisible(true);
  await setBlocked(db, 'off1bad', true, Date.now());
  await takeHello(incoming('off1bad', hello('Bad')));
  expect(usePeople.getState().people).toEqual([]);
});

test('ordinary messages pass through', async () => {
  expect(
    await takeHello(incoming('off1bo', '{"v":1,"text":"hi","page":0}')),
  ).toBe(false);
});

test('Reset this phone switches Visible nearby off in memory too', async () => {
  attachHello();
  await new Promise<void>(done => setTimeout(done, 0));
  await useHello.getState().setVisible(true);
  expect(useHello.getState().visible).toBe(true);
  await useIdentity.getState().reset();
  expect(useHello.getState()).toMatchObject({
    visible: false,
    profileId: null,
  });
});

test('a hello that didn’t go is tried again at once, not in ten minutes', async () => {
  await useHello.getState().setVisible(true);
  jest
    .spyOn(mesh, 'sendDirect')
    .mockRejectedValueOnce(new Error('out of range'));
  await expect(sayHello('off1bo', NOW)).rejects.toThrow('out of range');
  await sayHello('off1bo', NOW + 1000);
  expect(sent.map(s => s.peer)).toEqual(['off1bo']);
});

test('two calls at once send one hello', async () => {
  await useHello.getState().setVisible(true);
  await Promise.all([sayHello('off1bo', NOW), sayHello('off1bo', NOW)]);
  expect(sent).toHaveLength(1);
});

test('a hello is answered, so a phone that dropped the first learns the name', async () => {
  await useHello.getState().setVisible(true);
  await sayHello('off1bo', Date.now() - 60_000);
  sent = [];
  await takeHello(incoming('off1bo', hello('Bo')));
  expect(sent.map(s => s.peer)).toEqual(['off1bo']);
  // Their answer to that isn't answered in turn.
  await takeHello(incoming('off1bo', hello('Bo')));
  await takeHello(incoming('off1bo', hello('Bo')));
  expect(sent).toHaveLength(1);
});

test('no answer to a blocked phone or a friend', async () => {
  await useHello.getState().setVisible(true);
  await setBlocked(db, 'off1bad', true, Date.now());
  await useFriends
    .getState()
    .ask('off1fr', useProfiles.getState().profiles[0].id, 7);
  sent = [];
  for (const who of ['off1bad', 'off1fr'])
    await takeHello(incoming(who, hello('X')));
  expect(sent).toEqual([]);
});

test('switched on in setup, before there is a profile: whoever is in range hears it once setup ends', async () => {
  await useIdentity.getState().reset();
  attachHello();
  // As at launch: what was saved is read long before setup gets to the switch.
  await useHello.getState().load();
  await useHello.getState().setVisible(true);
  useNearby.setState({ present: ['off1bo'] });
  await sayHello('off1bo');
  expect(sent).toEqual([]);
  await useIdentity.getState().completeOnboarding(emptyDraft('Tara'));
  await new Promise<void>(resolve => {
    setImmediate(() => resolve());
  });
  expect(
    sent.map(({ peer, body }) => [peer, decodeHello(body, Date.now())?.name]),
  ).toEqual([['off1bo', 'Tara']]);
});

test('a phone set up before 1.2, with nothing saved, stays off', async () => {
  await useHello.getState().load();
  expect(useHello.getState().visible).toBe(false);
});

describe('a hello goes again until it arrives', () => {
  const wait = async () => {
    jest.advanceTimersByTime(HELLO_AGAIN_MS + 1);
    await new Promise<void>(resolve => {
      setImmediate(() => resolve());
    });
  };
  beforeEach(async () => {
    attachHello();
    await useHello.getState().load();
    await useHello.getState().setVisible(true);
    useNearby.setState({ present: ['off1bo'] });
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test('nothing said it arrived: again after half a minute, five times at most', async () => {
    await sayHello('off1bo');
    for (let i = 0; i < 8; i++) await wait();
    expect(sent).toHaveLength(5);
  });

  test('once it arrived, no more', async () => {
    await sayHello('off1bo');
    mesh.emit({ type: 'chat_status', messageId: 'id1', status: 'delivered' });
    await wait();
    expect(sent).toHaveLength(1);
  });

  test('not to a phone that has left, nor once the switch is off', async () => {
    await sayHello('off1bo');
    useNearby.setState({ present: [] });
    await wait();
    expect(sent).toHaveLength(1);
    useNearby.setState({ present: ['off1bo'] });
    await sayHello('off1bo');
    expect(sent).toHaveLength(2);
    await useHello.getState().setVisible(false);
    await wait();
    expect(sent).toHaveLength(2);
  });
});

describe('hiding', () => {
  const setup = async (visible: string | null, chosen: string | null) => {
    await db.execute("DELETE FROM kv WHERE k LIKE 'nearby_visible%'");
    if (visible) await kvSet(db, KV_VISIBLE_NEARBY, visible);
    if (chosen) await kvSet(db, KV_VISIBLE_CHOSEN, chosen);
    await useHello.getState().load();
  };

  test('the mesh is told the saved choice, and each new one', async () => {
    await setup('1', null);
    expect(mesh.visible).toBe(true);
    await useHello.getState().setVisible(false);
    expect(mesh.visible).toBe(false);
    await setup(null, null);
    expect(mesh.visible).toBe(false);
  });

  test('the question comes once, and only to a hidden phone that has not chosen', async () => {
    const ask = () => useSyncAsk.getState().askVisible();
    const asking = () => useSyncAsk.getState().asking;
    const host = useSyncAsk.getState().addHost();
    await setup('0', null);
    const waiting = ask();
    expect(asking()).toBe(true);
    await useSyncAsk.getState().answer(false);
    await waiting;
    await ask();
    expect(asking()).toBe(false);
    // The answer is kept for the next launch.
    await useHello.getState().load();
    expect(useHello.getState()).toMatchObject({ visible: false, chosen: true });
    await setup('1', null);
    await ask();
    expect(asking()).toBe(false);
    // Reset settings hides the phone and lets it be asked again.
    await resetSettings();
    expect(mesh.visible).toBe(false);
    const again = ask();
    expect(asking()).toBe(true);
    await useSyncAsk.getState().answer(true);
    await again;
    expect(mesh.visible).toBe(true);
    useSyncAsk.getState().dropHost(host);
  });
});

test('the note about sync is only for a phone set up before it', async () => {
  // Set up above, by this version.
  await useSyncAsk.getState().load();
  expect(useSyncAsk.getState().noted).toBe(true);
  await kvSet(db, KV_SYNC_NOTE, '');
  await useSyncAsk.getState().load();
  expect(useSyncAsk.getState().noted).toBe(false);
});
