// SPDX-License-Identifier: AGPL-3.0-or-later
import { AppState } from 'react-native';

import { addCircle } from '../../src/data/circles';
import { setBlocked } from '../../src/data/direct';
import { upsertFriend } from '../../src/data/friends';
import { saveIncomingChat } from '../../src/data/messages';
import type { Db } from '../../src/data/schema';
import { encodeChat } from '../../src/domain/docs';
import { encodeFriendSignal } from '../../src/domain/friends';
import { encodeHello } from '../../src/domain/hello';
import { DEFAULT_NOTIFICATIONS } from '../../src/domain/notificationPrefs';
import { FakeMeshNetwork } from '../../src/mesh/FakeMeshService';
import type { FakeMeshService } from '../../src/mesh/FakeMeshService';
import { FakeNotifier } from '../../src/notify/FakeNotifier';
import { attachChat, useChat } from '../../src/stores/chat';
import { attachCircles, useCircles } from '../../src/stores/circles';
import { attachDirect, useDirect } from '../../src/stores/direct';
import {
  attachFriends,
  persistIncomingDirect,
  useFriends,
} from '../../src/stores/friends';
import { takeHello } from '../../src/stores/hello';
import { useNoticeState } from '../../src/stores/notices';
import { useNotificationPrefs } from '../../src/stores/notificationPrefs';
import {
  attachNotify,
  noticesNow,
  syncReminders,
} from '../../src/stores/notify';
import { useDebug } from '../../src/stores/debug';
import { useEvents } from '../../src/stores/events';
import type { CircleEvents } from '../../src/stores/events';
import { useIdentity } from '../../src/stores/identity';
import { useLibrary } from '../../src/stores/library';
import { useLoans } from '../../src/stores/loans';
import { upsertLoan } from '../../src/data/loans';
import type { Loan } from '../../src/domain/loans';
import {
  askToNotify,
  attachNotifyAsk,
} from '../../src/stores/notifyPermission';
import { configureServices } from '../../src/stores/services';
import { migratedMemoryDb } from '../../test-support/memoryDb';

const settle = async () => {
  for (let i = 0; i < 30; i++) await new Promise<void>(r => setImmediate(r));
};
const onScreen = (state: 'active' | 'background') => {
  (AppState as { currentState: string }).currentState = state;
};

let db: Db;
let me: FakeMeshService;
let peer: FakeMeshService;
let notifier: FakeNotifier;
let circle: string;
let route: string | null;
let detach: () => void;

async function setUp(before?: () => Promise<void>) {
  db = await migratedMemoryDb();
  const network = new FakeMeshNetwork();
  me = network.createDevice('off1me');
  peer = network.createDevice('off1peer');
  me.setChatSink(async c => saveIncomingChat(db, c));
  me.setDirectSink(async d =>
    (await takeHello(d)) ? false : persistIncomingDirect(d),
  );
  notifier = new FakeNotifier();
  configureServices({ mesh: me, db: Promise.resolve(db), notifier });
  useCircles.setState({
    circles: [],
    activeCircleId: null,
    requests: [],
    joinRequests: [],
  });
  useFriends.getState().reset();
  useDirect.getState().reset();
  useChat.setState({ circleId: null, bookId: null, messages: [] });
  useNoticeState.setState({ seen: new Set(), since: 0 });
  useNotificationPrefs.setState({ choices: DEFAULT_NOTIFICATIONS });
  useIdentity.setState({ phase: 'loading', meshStatus: 'idle', address: null });
  useEvents.setState({ byCircle: {} });
  useLibrary.setState({ loaded: false, sessions: [] });
  useLoans.setState({ loans: [] });
  await before?.();
  route = null;
  onScreen('background');
  attachCircles();
  attachDirect();
  attachChat();
  detach = attachNotify({ focusedRoute: () => route });
  await me.startSync();
  await peer.startSync();
  circle = await me.createCircle('Club');
  await me.invite(circle, 'off1peer');
  await addCircle(db, circle, 'Club', 1);
  await useCircles.getState().refresh();
  await settle();
}

beforeAll(() => attachFriends());
beforeEach(() => setUp());
afterEach(() => detach());

const say = (text: string) =>
  peer.sendDirect('off1me', encodeChat({ v: 1, text, page: 0 }));

test('a direct message posts its sender and text', async () => {
  await say('Is that Middlemarch?');
  await settle();
  expect(notifier.posted).toEqual([
    expect.objectContaining({
      channel: 'messages',
      title: 'off1peer',
      body: 'Is that Middlemarch?',
      threadId: 'direct:off1peer',
    }),
  ]);
});

test('the Debug screen shows how long a message took to become a notification', async () => {
  await say('hi');
  await settle();
  const line = useDebug.getState().events.find(e => e.type === 'notify.posted');
  expect(line?.detail).toMatch(/^sent→posted \d+ s, received→posted \d+ ms$/);
});

test('a circle message posts for its circle, hiding a page ahead of yours', async () => {
  await peer.sendChat(
    circle,
    encodeChat({ v: 1, text: 'He dies!', page: 300 }),
  );
  await settle();
  expect(notifier.posted).toEqual([
    expect.objectContaining({
      channel: 'circleChats',
      title: 'off1peer · Club',
      body: 'Spoiler',
    }),
  ]);
});

test('a blocked sender posts nothing, in a circle too', async () => {
  await setBlocked(db, 'off1peer', true, 1);
  await useDirect.getState().refresh();
  await say('hi');
  await peer.sendChat(circle, encodeChat({ v: 1, text: 'hi', page: 0 }));
  await settle();
  expect(notifier.posted).toEqual([]);
});

test('a hello posts nothing, and a friend signal is never a message', async () => {
  await peer.sendDirect(
    'off1me',
    encodeHello({
      name: 'Bo',
      look: { symbol: null, colour: 'plum' },
      at: Date.now(),
    }),
  );
  await peer.sendDirect(
    'off1me',
    encodeFriendSignal({
      rc: 'friend',
      t: 'ask',
      days: 7,
      card: { name: 'Bo' },
    }),
  );
  await settle();
  expect(notifier.posted).toEqual([
    expect.objectContaining({
      channel: 'requests',
      body: 'Would like to be friends',
    }),
  ]);
});

test('the same message delivered twice posts once', async () => {
  const message = { messageId: 'x1', sender: 'off1peer', body: 'hi', ts: 1 };
  me.receiveDirect(message);
  await settle();
  me.receiveDirect(message);
  await settle();
  expect(notifier.posted).toHaveLength(1);
});

test('nothing for the chat on screen, but a message once you are elsewhere', async () => {
  await useDirect.getState().open('off1peer');
  route = 'Direct';
  onScreen('active');
  await say('here');
  await settle();
  expect(notifier.posted).toEqual([]);
  // Another tab: the conversation stays open underneath.
  route = 'LogHome';
  await say('there');
  await settle();
  expect(notifier.posted.map(p => p.body)).toEqual(['there']);
});

test('the open circle chat is quiet only while its screen shows', async () => {
  await useChat.getState().open(circle);
  route = 'CircleHome';
  onScreen('active');
  await peer.sendChat(circle, encodeChat({ v: 1, text: 'a', page: 0 }));
  await settle();
  expect(notifier.posted).toEqual([]);
  onScreen('background');
  await peer.sendChat(circle, encodeChat({ v: 1, text: 'b', page: 0 }));
  await settle();
  expect(notifier.posted.map(p => p.body)).toEqual(['b']);
});

test('opening a conversation clears its notifications', async () => {
  await say('hi');
  await settle();
  await useDirect.getState().open('off1peer');
  await settle();
  expect(notifier.clearedThreads).toContain('direct:off1peer');
  expect(notifier.posted).toEqual([]);
});

test('an invite and a join request each post once', async () => {
  me.emit({
    type: 'connection_request',
    from: 'off1peer',
    name: 'Bo',
    initialMessage: 'Poets',
  });
  await settle();
  useCircles.setState({
    joinRequests: [
      { from: 'off1cy', name: 'Cy', circleId: circle, circleName: 'Club' },
    ],
  });
  await settle();
  await useCircles.getState().refresh();
  await settle();
  expect(notifier.posted.map(p => p.body)).toEqual([
    'Bo invited you',
    'Would like to join Club',
  ]);
});

test('requests already waiting when the app starts post nothing', async () => {
  detach();
  await setUp(async () => {
    await upsertFriend(db, {
      address: 'off1old',
      profileId: '',
      days: 7,
      since: Date.now(),
      lapsesAt: Date.now() + 86_400_000,
      lastReviewed: Date.now(),
      state: 'pending_in',
      card: null,
    });
  });
  await useFriends.getState().load();
  await settle();
  expect(notifier.posted).toEqual([]);
});

const friendRow = (state: 'active' | 'pending_out', since: number) => ({
  address: 'off1ana',
  profileId: '',
  days: 7,
  since,
  lapsesAt: since + 7 * 86_400_000,
  lastReviewed: since,
  state,
  card: null,
});

const loan = (over: Partial<Loan>): Loan => ({
  id: 'L1',
  bookId: 'b1',
  role: 'borrower',
  peer: { address: 'off1ana', name: 'Ana', emoji: '', colour: '' },
  profileId: '',
  edition: {
    isbn: '1',
    title: 'Dune',
    author: 'Frank Herbert',
    totalPages: 600,
    published: null,
    publisher: null,
    coverId: null,
  } as Loan['edition'],
  state: 'offered',
  returnBy: null,
  progress: null,
  progressAt: null,
  extras: null,
  coverFileId: null,
  restored: false,
  createdAt: Date.now(),
  closedAt: null,
  ...over,
});

test('a friend saying yes, and each loan step, post once under Requests (2026-12-05)', async () => {
  await upsertFriend(db, friendRow('active', Date.now()));
  await useFriends.getState().load();
  await settle();
  useLoans.setState({ loans: [loan({})] });
  await settle();
  useLoans.setState({
    loans: [loan({ id: 'L2', role: 'lender', state: 'active' })],
  });
  await settle();
  useLoans.setState({
    loans: [loan({ id: 'L2', role: 'lender', state: 'giving_back' })],
  });
  await settle();
  useLoans.setState({
    loans: [loan({ id: 'L3', state: 'returned', closedAt: Date.now() })],
  });
  await settle();
  expect(notifier.posted.map(p => `${p.title}: ${p.body}`)).toEqual([
    "off1ana: You're friends now",
    'Ana: Would like to lend you Dune',
    "Ana: Has your copy of Dune. It's on Lent until it is back",
    'Ana: Is giving back Dune',
    'Ana: Has Dune back',
  ]);
  expect(notifier.posted.every(p => p.channel === 'requests')).toBe(true);
});

test('friendships and loans from before the app started post nothing', async () => {
  detach();
  await setUp(async () => {
    await upsertFriend(db, friendRow('active', Date.now()));
    await upsertLoan(db, loan({ role: 'lender', state: 'active' }));
  });
  await useFriends.getState().load();
  await useLoans.getState().load();
  await settle();
  expect(notifier.posted).toEqual([]);
});

test('with Requests off, loan steps post nothing', async () => {
  await useNotificationPrefs.getState().set('requests', false);
  useLoans.setState({ loans: [loan({})] });
  await settle();
  expect(notifier.posted).toEqual([]);
});

test('the badge is the number of notices waiting', async () => {
  await say('hi');
  await settle();
  expect(noticesNow(Date.now()).length).toBeGreaterThan(0);
  expect(notifier.badge).toBe(noticesNow(Date.now()).length);
});

test('permission is asked only while the phone has not been asked', async () => {
  await askToNotify();
  expect(notifier.asked).toBe(0);
  notifier.state = 'notAsked';
  await askToNotify();
  expect(notifier.asked).toBe(1);
});

test('a phone with a profile is asked once, at the end of onboarding or at its next launch (2026-12-05)', async () => {
  notifier.state = 'notAsked';
  useIdentity.setState({ phase: 'onboarding' });
  const stop = attachNotifyAsk();
  await settle();
  expect(notifier.asked).toBe(0);
  useIdentity.setState({ phase: 'ready' });
  await settle();
  expect(notifier.asked).toBe(1);
  stop();
  // The next launch: the phone was asked, so nothing shows.
  const again = attachNotifyAsk();
  await settle();
  expect(notifier.asked).toBe(1);
  again();
});

test('sending your first message asks for permission', async () => {
  notifier.state = 'notAsked';
  await useDirect.getState().open('off1peer');
  await useDirect.getState().send('hi');
  await settle();
  expect(notifier.asked).toBe(1);
});

describe('reminders', () => {
  const HOUR = 3_600_000;
  const event = () => ({
    id: 'e1',
    title: 'Part two',
    place: 'Library',
    startsAt: Date.now() + 5 * HOUR,
    endsAt: Date.now() + 6 * HOUR,
    hostAddress: 'off1peer',
  });
  const meetups = (over: Partial<CircleEvents> = {}) => ({
    [circle]: {
      circleId: circle,
      circleName: 'Club',
      events: [event()],
      responses: {},
      members: [],
      myRole: 'member' as const,
      ...over,
    },
  });
  const ids = (prefix: string) =>
    [...notifier.scheduled.keys()].filter(id => id.startsWith(prefix));

  beforeEach(async () => {
    useIdentity.setState({
      phase: 'ready',
      meshStatus: 'running',
      address: 'off1me',
    });
    useLibrary.setState({ loaded: true, sessions: [] });
    useEvents.setState({ byCircle: meetups() });
    await settle();
  });

  test('a meetup is scheduled from the events', () => {
    expect(ids('meetup:')).toEqual([`meetup:${circle}:e1:0`]);
  });

  test('cancelling it, or answering no, removes its reminder', async () => {
    useEvents.setState({
      byCircle: meetups({ events: [{ ...event(), cancelled: true }] }),
    });
    await settle();
    expect(ids('meetup:')).toEqual([]);
    useEvents.setState({ byCircle: meetups() });
    await settle();
    useEvents.setState({
      byCircle: meetups({ responses: { 'e1.0.off1me': 'no' } }),
    });
    await settle();
    expect(ids('meetup:')).toEqual([]);
  });

  test('logging today removes only today\u2019s reading reminder', async () => {
    await useNotificationPrefs.getState().set('readingReminder', true);
    await useNotificationPrefs.getState().setReminderTime(23 * 60 + 59);
    await settle();
    const before = ids('reading:');
    expect(before).toHaveLength(14);
    useLibrary.setState({
      sessions: [
        {
          id: 's',
          startPage: 0,
          endPage: 2,
          minutes: 1,
          endedAt: Date.now(),
          source: 'manual',
        },
      ] as never,
    });
    await settle();
    expect(ids('reading:')).toEqual(before.slice(1));
  });

  test('turning a switch off cancels its reminders', async () => {
    await useNotificationPrefs.getState().set('meetups', false);
    await settle();
    expect(ids('meetup:')).toEqual([]);
  });

  // Before the mesh is up, a circle's meetups read as none at all.
  test('a start with the mesh or the meetups not up yet cancels nothing', async () => {
    useIdentity.setState({ meshStatus: 'starting' });
    useEvents.setState({ byCircle: meetups({ events: [] }) });
    await settle();
    expect(ids('meetup:')).toHaveLength(1);
    useIdentity.setState({ meshStatus: 'running' });
    useEvents.setState({ byCircle: {} });
    await syncReminders();
    expect(ids('meetup:')).toHaveLength(1);
  });

  test('Reset this phone cancels and clears everything', async () => {
    await say('hi');
    await settle();
    useIdentity.setState({
      phase: 'onboarding',
      meshStatus: 'idle',
      address: null,
    });
    await settle();
    expect(notifier.scheduled.size).toBe(0);
    expect(notifier.posted).toEqual([]);
    expect(notifier.badge).toBe(0);
  });
});

describe('a book a member suggests', () => {
  const suggestion = (id: string) => ({
    id,
    by: 'off1peer',
    name: 'Ana',
    at: 1,
    state: 'waiting' as const,
    book: {
      title: `Book ${id}`,
      author: '',
      totalPages: 1,
      wordsPerPage: 275,
      startDate: '2027-01-01',
      targetFinish: '2027-01-02',
    },
  });
  const holds = (...ids: string[]) => ({
    [circle]: {
      circleId: circle,
      circleName: 'Club',
      events: [],
      responses: {},
      members: [],
      myRole: 'admin' as const,
      suggestions: ids.map(suggestion),
    },
  });
  const posted = () =>
    notifier.posted
      .map(p => p.id)
      .filter(id => id.startsWith('suggestion:'));

  test('is announced to an admin when it arrives, not when it waited since before', async () => {
    useIdentity.setState({ phase: 'ready', address: 'off1me' });
    useEvents.setState({ byCircle: holds('old') });
    await settle();
    expect(posted()).toEqual([]);
    useEvents.setState({ byCircle: holds('old', 'new') });
    await settle();
    expect(posted()).toEqual([`suggestion:${circle}:new`]);
  });
});
