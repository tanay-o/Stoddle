// SPDX-License-Identifier: AGPL-3.0-or-later
import {
  barOrder,
  nobodysNotices,
  tapOpens,
  waitingByPerson,
  waitingOf,
  waitingWords,
} from '../../src/domain/friendsBar';
import type { Notice, NoticeKind, NoticeRef } from '../../src/domain/notices';

const notice = (
  kind: NoticeKind,
  ref: NoticeRef,
  over: Partial<Notice> = {},
): Notice => ({
  id: `${kind}:${JSON.stringify(ref)}`,
  kind,
  title: 'Wren',
  line: '',
  at: null,
  actionable: true,
  people: true,
  ref,
  ...over,
});
const chat = (id: string): NoticeRef => ({
  type: 'conversation',
  kind: 'direct',
  id,
});
const offer = notice('loan_offer', chat('off1wren'));
const giveback = notice('loan_giveback', chat('off1wren'));
const unread = notice('unread', chat('off1wren'), { people: false });
const ask = notice('friend_request', { type: 'person', address: 'off1tess' });
const invite = notice('circle_invite', {
  type: 'invite',
  from: 'off1wren',
  name: 'Wren',
  circleName: 'Slow Sundays',
});
const join = notice('join_request', {
  type: 'join',
  from: 'off1tess',
  name: 'Tessa',
  circleId: 'c1',
  circleName: 'Sunday Readers',
});
const meetup = notice('meetup_new', {
  type: 'meetup',
  circleId: 'c1',
  eventId: 'e1',
  known: 'k',
});

test('each kind of notice is a book, a message or a request, from someone', () => {
  expect([offer, giveback, unread, ask, invite, join].map(waitingOf)).toEqual([
    { from: 'off1wren', kind: 'book' },
    { from: 'off1wren', kind: 'book' },
    { from: 'off1wren', kind: 'message' },
    { from: 'off1tess', kind: 'request' },
    { from: 'off1wren', kind: 'request' },
    { from: 'off1tess', kind: 'request' },
  ]);
});

test('news, a circle’s chat, meetups and a friendship to review are nobody’s', () => {
  const person: NoticeRef = { type: 'person', address: 'off1wren' };
  for (const n of [
    meetup,
    notice('friend_new', person),
    notice('friend_review', person),
    notice('loan_accepted', chat('off1wren')),
    notice('loan_returned', chat('off1wren')),
    notice('unread', { type: 'conversation', kind: 'circle', id: 'c1' }),
    notice('bloom', { type: 'bloom' }),
  ])
    expect(waitingOf(n)).toBeNull();
});

test('a person has each kind once, in the ring’s order, and all their notices', () => {
  const by = waitingByPerson([invite, unread, offer, ask, giveback]);
  expect([...by.keys()]).toEqual(['off1wren', 'off1tess']);
  expect(by.get('off1wren')).toEqual({
    kinds: ['book', 'message', 'request'],
    notices: [invite, unread, offer, giveback],
    name: 'Wren',
  });
});

test('someone blocked is never there', () => {
  expect(waitingByPerson([offer, ask], ['off1wren']).has('off1wren')).toBe(
    false,
  );
});

test('the bar: waiting first, then nearby, then friends, each once', () => {
  expect(barOrder(['w', 'both'], ['n', 'both'], ['f', 'n', 'w'])).toEqual([
    'w',
    'both',
    'n',
    'f',
  ]);
});

test('a tap opens the page only when there is something to answer', () => {
  const of = (...n: Notice[]) => waitingByPerson(n).get('off1wren');
  expect(tapOpens(undefined)).toBe('chat');
  expect(tapOpens(of(unread))).toBe('chat');
  expect(tapOpens(of(offer))).toBe('page');
  expect(tapOpens(of(unread, invite))).toBe('page');
});

test('Waiting for you keeps what isn’t waiting from one person', () => {
  const news = notice('friend_new', { type: 'person', address: 'off1wren' });
  const bloom = notice('bloom', { type: 'bloom' }, { people: false });
  expect(nobodysNotices([offer, ask, meetup, unread, news, bloom])).toEqual([
    meetup,
    news,
  ]);
});

test('it says what waits, for a screen reader', () => {
  const say = (...n: Notice[]) =>
    waitingWords(waitingByPerson(n).get('off1wren'));
  expect(say()).toBe('');
  expect(say(offer)).toBe('a book');
  expect(say(offer, giveback, unread, invite)).toBe(
    'books, a message and a request',
  );
});
