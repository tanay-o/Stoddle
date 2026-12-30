// SPDX-License-Identifier: AGPL-3.0-or-later
import { setBookLookup } from '../../src/data/bookLookup';
import type { BookLookup } from '../../src/data/bookLookup';
import type { Db } from '../../src/data/schema';
import { checkedIn, rsvpCounts } from '../../src/domain/events';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { MeshError } from '../../src/mesh/MeshError';
import {
  CheckInRefusedError,
  EventFullError,
  EventInvalidError,
  activeMeetups,
  attachEvents,
  upcoming,
  useEvents,
} from '../../src/stores/events';
import type { EventDraft } from '../../src/stores/events';
import { useIdentity } from '../../src/stores/identity';
import { attachNearby, useNearby } from '../../src/stores/nearby';
import { attachCircle, useCircle } from '../../src/stores/circle';
import { attachCircles, useCircles } from '../../src/stores/circles';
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

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const T0 = Date.UTC(2026, 10, 20, 18);

let db: Db;
let network: FakeMeshNetwork;
let me: FakeMeshService;
let peer: FakeMeshService;
let circleId: string;
let clock: jest.SpyInstance<number, []>;
let detach: (() => void) | null = null;

const events = () => useEvents.getState();
const circle = () => useEvents.getState().byCircle[circleId];

/** Points the stores at one phone and reloads the circle as that phone sees it. */
async function viewFrom(mesh: FakeMeshService): Promise<void> {
  configureServices({ mesh, db: Promise.resolve(db) });
  await flushAll();
  await events().refresh(circleId);
  useEvents.setState({ now: Date.now() }); // the store's own clock ticks every 30 seconds
}

const draft = (overrides: Partial<EventDraft> = {}): EventDraft => ({
  title: 'Chapter 3 meetup',
  place: 'The library',
  startsAt: T0,
  endsAt: T0 + 2 * HOUR,
  hostAddress: 'off1me',
  ...overrides,
});

beforeEach(async () => {
  clock = jest.spyOn(Date, 'now').mockReturnValue(T0 - 2 * HOUR);
  db = await migratedMemoryDb();
  network = new FakeMeshNetwork();
  me = network.createDevice('off1me');
  peer = network.createDevice('off1peer');
  useCircles.setState({
    circles: [],
    activeCircleId: null,
    requests: [],
    alarms: {},
  });
  useCircle.setState({
    circleId: null,
    name: null,
    book: null,
    members: [],
    myRole: null,
    isLastAdmin: false,
  });
  useEvents.setState({ byCircle: {}, now: Date.now() });
  useNearby.setState({ present: [], lostAt: {} });
  useIdentity.setState({ name: 'Ada', meshStatus: 'running' });

  // The peer's phone tracks its own neighbours, as the real app would.
  configureServices({ mesh: peer, db: Promise.resolve(db) });
  attachNearby();
  configureServices({ mesh: me, db: Promise.resolve(db) });
  attachCircles();
  attachCircle();
  detach = attachEvents();
  await me.startSync();
  await peer.startSync();

  const result = await useCircles.getState().createCircle({
    name: 'Sunday Readers',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    startDate: '2026-11-01',
    targetFinish: '2026-12-31',
  });
  if (!result.ok) throw new Error('create failed');
  circleId = result.id;
  useCircles.setState({ activeCircleId: circleId });
  await useCircle.getState().load(circleId);

  peer.on('connection_request', e => peer.acceptConnection(e.from, 'Bo'));
  await useCircle.getState().invite('off1peer');
  await flushAll();
  await peer.mapSet(circleId, 'p.off1peer', 'profile', 'name', {
    kind: 'text',
    value: 'Bo',
  });
  peer.flush(circleId, 'p.off1peer');
  await viewFrom(me);
});

afterEach(() => {
  detach?.();
  detach = null;
  clock.mockRestore();
});

describe('planning', () => {
  test('an admin plans a meetup and the member sees it, with names for the host', async () => {
    const id = await events().createEvent(circleId, draft({ capacity: 8 }));
    await viewFrom(peer);
    expect(circle().events).toEqual([
      expect.objectContaining({ id, title: 'Chapter 3 meetup', capacity: 8 }),
    ]);
    expect(circle().members.map(m => [m.name, m.role])).toEqual(
      expect.arrayContaining([
        ['Ada', 'admin'],
        ['Bo', 'member'],
      ]),
    );
    expect(circle().myRole).toBe('member');
    expect(upcoming(events()).map(i => i.event.id)).toEqual([id]);
  });

  test('a member cannot plan, edit or cancel a meetup', async () => {
    const id = await events().createEvent(circleId, draft());
    await viewFrom(peer);
    const notAdmin = expect.objectContaining({ code: 'NOT_ADMIN' });
    await expect(events().createEvent(circleId, draft())).rejects.toEqual(
      notAdmin,
    );
    await expect(
      events().updateEvent(circleId, id, draft({ title: 'Mine' })),
    ).rejects.toBeInstanceOf(MeshError);
    await expect(events().cancelEvent(circleId, id)).rejects.toEqual(notAdmin);
  });

  test('a meetup that breaks the rules is refused before anything is written', async () => {
    const mapSet = jest.spyOn(me, 'mapSet');
    await expect(
      events().createEvent(circleId, draft({ title: ' ', endsAt: T0 })),
    ).rejects.toEqual(
      new EventInvalidError(['TITLE_REQUIRED', 'END_NOT_AFTER_START']),
    );
    expect(mapSet).not.toHaveBeenCalled();
  });

  test('moving a repeating meetup starts a new series and ends the old one', async () => {
    const id = await events().createEvent(
      circleId,
      draft({ recurrence: { everyDays: 7, until: '2026-12-31' } }),
    );
    clock.mockReturnValue(T0 + 8 * 24 * HOUR); // the first two meetups have started
    const next = await events().updateEvent(
      circleId,
      id,
      draft({
        startsAt: T0 + HOUR,
        endsAt: T0 + 3 * HOUR,
        recurrence: { everyDays: 7, until: '2026-12-31' },
      }),
    );
    expect(next).not.toBe(id);
    const old = circle().events.find(e => e.id === id);
    expect(old?.recurrence?.until).toBe('2026-11-27');
    expect(circle().events.find(e => e.id === next)?.startsAt).toBe(T0 + HOUR);
  });

  test('renaming keeps the same meetup, and cancelling marks it for everyone', async () => {
    const id = await events().createEvent(
      circleId,
      draft({ recurrence: { everyDays: 7, until: '2026-12-31' } }),
    );
    expect(
      await events().updateEvent(
        circleId,
        id,
        draft({
          title: 'New name',
          recurrence: { everyDays: 7, until: '2026-12-31' },
        }),
      ),
    ).toBe(id);
    await events().cancelEvent(circleId, id);
    await viewFrom(peer);
    expect(circle().events).toEqual([
      expect.objectContaining({ id, title: 'New name', cancelled: true }),
    ]);
  });
});

describe('answers', () => {
  test('both phones count the same answers', async () => {
    const id = await events().createEvent(circleId, draft());
    await events().rsvp(circleId, id, 0, 'going');
    await viewFrom(peer);
    await events().rsvp(circleId, id, 0, 'maybe');
    const onTheirs = rsvpCounts(circle().responses, id, 0);
    await viewFrom(me);
    expect(rsvpCounts(circle().responses, id, 0)).toEqual(onTheirs);
    expect(onTheirs).toEqual({ going: 1, maybe: 1, no: 0 });
  });

  test('going is refused once the meetup is full', async () => {
    const id = await events().createEvent(circleId, draft({ capacity: 1 }));
    await events().rsvp(circleId, id, 0, 'going');
    await viewFrom(peer);
    await expect(events().rsvp(circleId, id, 0, 'going')).rejects.toBeInstanceOf(
      EventFullError,
    );
    await events().rsvp(circleId, id, 0, 'no');
    expect(rsvpCounts(circle().responses, id, 0)).toEqual({
      going: 1,
      maybe: 0,
      no: 1,
    });
  });
});

describe('check-in', () => {
  let id: string;

  beforeEach(async () => {
    id = await events().createEvent(circleId, draft());
    clock.mockReturnValue(T0 + 10 * MINUTE);
  });

  test('a member checks in only once the host opens check-in, and the host sees them', async () => {
    await viewFrom(peer);
    await expect(events().checkIn(circleId, id, 0)).rejects.toEqual(
      new CheckInRefusedError('not_open'),
    );

    await viewFrom(me);
    await events().openCheckIn(circleId, id, 0);
    await viewFrom(peer);
    expect(activeMeetups(events())).toEqual([
      expect.objectContaining({ checkInOpen: true }),
    ]);
    await events().checkIn(circleId, id, 0);

    await viewFrom(me);
    expect(checkedIn(circle().responses, id, 0).map(c => c.address)).toEqual([
      'off1me',
      'off1peer',
    ]);
  });

  test('a member away from the host is refused after 5 minutes, and can check in once back', async () => {
    await events().openCheckIn(circleId, id, 0);
    await viewFrom(peer);
    network.partition(['off1me'], ['off1peer']);
    clock.mockReturnValue(T0 + 16 * MINUTE);
    await expect(events().checkIn(circleId, id, 0)).rejects.toEqual(
      new CheckInRefusedError('host_away'),
    );

    network.heal();
    await flushAll();
    await events().checkIn(circleId, id, 0);
    expect(checkedIn(circle().responses, id, 0).map(c => c.address)).toContain(
      'off1peer',
    );
  });

  test('closing check-in stops new check-ins', async () => {
    await events().openCheckIn(circleId, id, 0);
    await events().closeCheckIn(circleId, id, 0);
    await viewFrom(peer);
    expect(activeMeetups(events())).toEqual([
      expect.objectContaining({ checkInOpen: false }),
    ]);
    await expect(events().checkIn(circleId, id, 0)).rejects.toEqual(
      new CheckInRefusedError('not_open'),
    );
  });

  test('only the host can open check-in, and not long before the meetup', async () => {
    await viewFrom(peer);
    await expect(events().openCheckIn(circleId, id, 0)).rejects.toThrow(
      'another member',
    );
    await viewFrom(me);
    clock.mockReturnValue(T0 - 31 * MINUTE);
    await expect(events().openCheckIn(circleId, id, 0)).rejects.toEqual(
      new CheckInRefusedError('not_started'),
    );
  });
});

test('event mode covers the 30 minutes before a meetup until its end', async () => {
  await events().createEvent(circleId, draft());
  useEvents.setState({ now: T0 - 31 * MINUTE });
  expect(activeMeetups(events())).toEqual([]);
  useEvents.setState({ now: T0 - 30 * MINUTE });
  expect(activeMeetups(events())).toHaveLength(1);
  useEvents.setState({ now: T0 + 2 * HOUR + 1 });
  expect(activeMeetups(events())).toEqual([]);
});

test('loadCircle reads full ShareCard for each member', async () => {
  await peer.mapSet(circleId, 'p.off1peer', 'profile', 'handle', {
    kind: 'text',
    value: 'bo_reads',
  });
  await peer.mapSet(circleId, 'p.off1peer', 'profile', 'genres', {
    kind: 'text',
    value: JSON.stringify(['Fantasy', 'Sci-fi']),
  });
  peer.flush(circleId, 'p.off1peer');
  await viewFrom(me);
  const bo = circle().members.find(m => m.address === 'off1peer');
  expect(bo?.card).toMatchObject({
    name: 'Bo',
    handle: 'bo_reads',
    genres: ['Fantasy', 'Sci-fi'],
  });
});
