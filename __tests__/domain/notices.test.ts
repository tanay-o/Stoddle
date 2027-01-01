// SPDX-License-Identifier: AGPL-3.0-or-later
import type { BloomRow } from '../../src/domain/bloom';
import { DAY_MS } from '../../src/domain/friends';
import type { Friend } from '../../src/domain/friends';
import {
  buildNotices,
  meetupKnownKey,
  noticeTab,
  seenIds,
} from '../../src/domain/notices';
import type {
  NoticeFacts,
  NoticeKind,
  NoticeRef,
} from '../../src/domain/notices';
import type { CircleEvent } from '../../src/domain/types';

const NOW = 1_800_000_000_000;

const friend = (over: Partial<Friend>): Friend => ({
  address: 'off1bo',
  profileId: 'p1',
  days: 30,
  since: NOW - DAY_MS,
  lapsesAt: NOW + 29 * DAY_MS,
  lastReviewed: NOW - DAY_MS,
  state: 'active',
  card: null,
  ...over,
});

const meetup = (over: Partial<CircleEvent> = {}): CircleEvent => ({
  id: 'e1',
  title: 'Dune night',
  place: 'Café',
  startsAt: NOW + DAY_MS,
  endsAt: NOW + DAY_MS + 3_600_000,
  hostAddress: 'off1host',
  ...over,
});

const facts = (over: Partial<NoticeFacts> = {}): NoticeFacts => ({
  me: 'off1me',
  now: NOW,
  friends: [],
  invites: [],
  joins: [],
  circles: [],
  conversations: [],
  bloom: [],
  seen: new Set(),
  nameOf: a => (a === 'off1bo' ? 'Bo' : 'Someone'),
  ...over,
});

describe('buildNotices', () => {
  test('requests and invites are actionable and come first, newest first', () => {
    const notices = buildNotices(
      facts({
        friends: [friend({ state: 'pending_in', address: 'off1bo' })],
        invites: [{ from: 'off1cy', name: 'Cy', circleName: 'Sunday' }],
        joins: [
          { from: 'off1di', name: 'Di', circleId: 'c1', circleName: 'Dune' },
        ],
        conversations: [
          {
            kind: 'direct',
            id: 'off1bo',
            title: 'Bo',
            last: 'hi',
            ts: NOW,
            unread: 1,
            spoiler: false,
          },
        ],
      }),
    );
    expect(notices.map(n => [n.kind, n.actionable])).toEqual([
      ['circle_invite', true],
      ['join_request', true],
      ['friend_request', true],
      ['unread', false],
    ]);
    expect(notices[2]).toMatchObject({
      title: 'Bo',
      line: 'Would like to be friends',
    });
    expect(notices[1].line).toBe('Would like to join Dune');
  });

  test('a seen notice goes, an actionable one stays', () => {
    const f = facts({
      friends: [
        friend({ state: 'pending_in', address: 'off1bo' }),
        friend({ address: 'off1cy', since: NOW - 5 }),
      ],
    });
    const first = buildNotices(f);
    expect(first.map(n => n.kind)).toEqual(['friend_request', 'friend_new']);
    const again = buildNotices({ ...f, seen: new Set(seenIds(first)) });
    expect(again.map(n => n.kind)).toEqual(['friend_request']);
  });

  test('a friendship due for review asks for one', () => {
    const notices = buildNotices(
      facts({ friends: [friend({ lastReviewed: NOW - 200 * DAY_MS })] }),
    );
    expect(notices[0]).toMatchObject({
      kind: 'friend_review',
      actionable: true,
    });
  });

  test('a meetup is new, then nothing once seen, then changed when it moves, then cancelled', () => {
    const circle = (e: CircleEvent) => [
      { circleId: 'c1', circleName: 'Dune', events: [e] },
    ];
    const first = buildNotices(facts({ circles: circle(meetup()) }));
    expect(first[0]).toMatchObject({
      kind: 'meetup_new',
      line: 'New meetup · Dune',
    });
    const seen = new Set(seenIds(first));
    expect(seen.has(meetupKnownKey('c1', 'e1'))).toBe(true);
    expect(buildNotices(facts({ circles: circle(meetup()), seen }))).toEqual(
      [],
    );
    const moved = buildNotices(
      facts({ circles: circle(meetup({ place: 'Library' })), seen }),
    );
    expect(moved[0].kind).toBe('meetup_changed');
    const off = buildNotices(
      facts({ circles: circle(meetup({ cancelled: true })), seen }),
    );
    expect(off[0].kind).toBe('meetup_cancelled');
  });

  test('your own meetups and past ones are not news', () => {
    const notices = buildNotices(
      facts({
        circles: [
          {
            circleId: 'c1',
            circleName: 'Dune',
            events: [
              meetup({ id: 'mine', hostAddress: 'off1me' }),
              meetup({
                id: 'old',
                startsAt: NOW - 2 * DAY_MS,
                endsAt: NOW - DAY_MS,
              }),
            ],
          },
        ],
      }),
    );
    expect(notices).toEqual([]);
  });

  test('Bloom earned in a day is one notice; an unlock is its own; old and demo rows are not', () => {
    const row = (over: Partial<BloomRow>): BloomRow => ({
      key: 'k',
      amount: 5,
      kind: 'log' as BloomRow['kind'],
      ref: null,
      day: '2027-01-15',
      createdAt: NOW - 1000,
      ...over,
    });
    const notices = buildNotices(
      facts({
        bloom: [
          row({ key: 'a', amount: 5 }),
          row({ key: 'b', amount: 10, createdAt: NOW - 500 }),
          row({ key: 'unlock:x:1', amount: -20, kind: 'unlock' }),
          row({
            key: 'old',
            amount: 50,
            createdAt: NOW - 30 * DAY_MS,
            day: '2026-12-01',
          }),
          row({ key: 'demo', amount: 99, kind: 'demo' }),
        ],
      }),
    );
    expect(notices.map(n => n.title)).toEqual([
      '+15 Bloom',
      'New cover opened',
    ]);
  });

  test('friendships and Bloom from before notices began are not news', () => {
    const notices = buildNotices(
      facts({
        since: NOW - 100,
        friends: [friend({ address: 'off1cy', since: NOW - DAY_MS })],
        bloom: [
          {
            key: 'a',
            amount: 5,
            kind: 'unlock',
            ref: null,
            day: 'd',
            createdAt: NOW - 1000,
          },
        ],
      }),
    );
    expect(notices).toEqual([]);
  });
});

describe('noticeTab', () => {
  const person: NoticeRef = { type: 'person', address: 'off1bo' };
  const direct: NoticeRef = {
    type: 'conversation',
    kind: 'direct',
    id: 'off1bo',
  };
  const bloom: NoticeRef = { type: 'bloom' };
  const atMeetup: NoticeRef = {
    type: 'meetup',
    circleId: 'c1',
    eventId: 'e1',
    known: 'k',
  };
  const cases: [NoticeKind, NoticeRef, string][] = [
    ['friend_request', person, 'Messages'],
    ['friend_new', person, 'Messages'],
    ['friend_review', person, 'Me'],
    [
      'circle_invite',
      { type: 'invite', from: 'off1bo', name: 'Bo', circleName: 'Dune' },
      'Circles',
    ],
    [
      'join_request',
      {
        type: 'join',
        from: 'off1bo',
        name: 'Bo',
        circleId: 'c1',
        circleName: 'Dune',
      },
      'Circles',
    ],
    ['meetup_new', atMeetup, 'Events'],
    ['meetup_changed', atMeetup, 'Events'],
    ['meetup_cancelled', atMeetup, 'Events'],
    ['unread', direct, 'Messages'],
    ['unread', { type: 'conversation', kind: 'circle', id: 'c1' }, 'Circles'],
    ['loan_offer', direct, 'Messages'],
    ['loan_giveback', direct, 'Messages'],
    ['loan_accepted', direct, 'Messages'],
    ['loan_returned', direct, 'Messages'],
    ['bloom', bloom, 'Log'],
    ['unlock', bloom, 'Log'],
  ];
  test.each(cases)('%s (%j) counts on %s', (kind, ref, tab) => {
    expect(noticeTab({ kind, ref })).toBe(tab);
  });
});

test('a suggested book waits for the admins of its circle, never for who suggested it', () => {
  const suggestion = (id: string, by: string, state = 'waiting') => ({
    id,
    by,
    name: 'Bo',
    at: NOW,
    state: state as 'waiting' | 'declined',
    book: {
      title: `Book ${id}`,
      author: '',
      totalPages: 1,
      wordsPerPage: 275,
      startDate: '2027-01-01',
      targetFinish: '2027-01-02',
    },
  });
  const from = (myRole: 'admin' | 'member') =>
    buildNotices(
      facts({
        circles: [
          {
            circleId: 'c1',
            circleName: 'Dune',
            events: [],
            myRole,
            suggestions: [
              suggestion('a', 'off1bo'),
              suggestion('b', 'off1me'),
              suggestion('c', 'off1bo', 'declined'),
            ],
          },
        ],
      }),
    );
  expect(from('member')).toEqual([]);
  const [only, ...rest] = from('admin');
  expect(rest).toEqual([]);
  expect(only).toMatchObject({
    kind: 'book_suggestion',
    title: 'Book a',
    line: 'Suggested by Bo',
    actionable: true,
    ref: { type: 'suggestion', from: 'off1bo', circleId: 'c1', id: 'a' },
  });
  expect(noticeTab(only!)).toBe('Circles');
});
