// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Notice, NoticeKind, NoticeRef } from '../../src/domain/notices';
import {
  spokenBadge,
  tabBadges,
  tabLabel,
  withoutGemCounts,
} from '../../src/features/tabBadges';
import type { TabName, TabState } from '../../src/features/tabBadges';

const ALL: TabName[] = ['Log', 'Circles', 'Messages', 'Events', 'Me'];
const quiet: TabState = {
  notices: [],
  circleUnread: 0,
  directUnread: 0,
  timerRunning: false,
  eventMode: false,
  onDial: ALL,
};

const notice = (kind: NoticeKind, ref: NoticeRef): Notice => ({
  id: kind,
  kind,
  title: '',
  line: '',
  at: null,
  actionable: false,
  people: false,
  ref,
});
const direct: NoticeRef = { type: 'conversation', kind: 'direct', id: 'bo' };
const bloom = notice('bloom', { type: 'bloom' });
const unlock = notice('unlock', { type: 'bloom' });
const invite = notice('circle_invite', {
  type: 'invite',
  from: 'bo',
  name: 'Bo',
  circleName: 'Dune',
});
const friend = notice('friend_request', { type: 'person', address: 'bo' });
const review = notice('friend_review', { type: 'person', address: 'bo' });
const loan = notice('loan_offer', direct);
const unread = notice('unread', direct);
const meetup = notice('meetup_new', {
  type: 'meetup',
  circleId: 'c1',
  eventId: 'e1',
  known: 'k',
});

const counts = (state: Partial<TabState>) =>
  Object.fromEntries(
    Object.entries(tabBadges({ ...quiet, ...state })).map(([tab, badge]) => [
      tab,
      badge.count,
    ]),
  );
const said = (tab: TabName, state: Partial<TabState>) =>
  spokenBadge(tabBadges({ ...quiet, ...state })[tab]);

test('a quiet phone shows no badges', () => {
  expect(tabBadges(quiet)).toEqual({});
});

test('each notification counts once, on the tab where it opens', () => {
  expect(
    counts({
      notices: [bloom, unlock, invite, friend, review, loan, meetup],
    }),
  ).toEqual({ Log: 2, Circles: 1, Messages: 2, Events: 1, Me: 1 });
});

test('a message counts on Messages only: its notice adds nothing, on the bell or there', () => {
  expect(counts({ notices: [unread], directUnread: 3 })).toEqual({
    Messages: 3,
  });
});

test('circle chat counts on Circles, with requests', () => {
  expect(counts({ circleUnread: 3, notices: [invite] })).toEqual({
    Circles: 4,
  });
  expect(said('Circles', { circleUnread: 3, notices: [invite] })).toBe(
    '1 request, 3 unread',
  );
  expect(said('Circles', { notices: [invite, invite] })).toBe('2 requests');
});

test('what each badge says', () => {
  expect(said('Messages', { directUnread: 1 })).toBe('1 unread message');
  expect(said('Messages', { directUnread: 120, notices: [friend] })).toBe(
    '120 unread messages, 1 waiting',
  );
  expect(said('Events', { notices: [meetup] })).toBe('1 meetup update');
  expect(said('Me', { notices: [review, review] })).toBe('2 friends to review');
  expect(said('Me', {})).toBe('');
});

test('the bell holds Shelf’s count', () => {
  const badge = tabBadges({ ...quiet, notices: [bloom] }).Log!;
  expect(badge).toEqual({
    count: 1,
    spoken: '1 waiting',
    dot: null,
    gems: { notifications: 1 },
    gemKinds: { notifications: ['bloom'] },
    kinds: ['bloom'],
    stays: [],
  });
  expect(withoutGemCounts(badge, 1)).toBeUndefined();
  // A screen whose gems don't include the bell leaves the count on the tab.
  expect(withoutGemCounts(badge, 0)).toBe(badge);
});

test('the timer is a dot under the count, and comes back when the bell carries it', () => {
  expect(tabBadges({ ...quiet, timerRunning: true }).Log).toEqual({
    count: 0,
    spoken: '',
    dot: 'timer running',
  });
  const both = tabBadges({ ...quiet, timerRunning: true, notices: [bloom] });
  expect(spokenBadge(both.Log)).toBe('1 waiting, timer running');
  const moved = withoutGemCounts(both.Log, 1);
  expect(moved?.count).toBe(0);
  expect(spokenBadge(moved)).toBe('timer running');
});

test('a meetup now is a dot on Events', () => {
  expect(said('Events', { eventMode: true })).toBe('meetup now');
});

test('a tab that isn’t on the dial counts on the bell', () => {
  const state = {
    notices: [bloom, meetup],
    circleUnread: 2,
    directUnread: 1,
    onDial: ['Log', 'Messages', 'Me'] as TabName[],
  };
  expect(counts(state)).toEqual({ Log: 4, Messages: 1 });
  expect(tabBadges({ ...quiet, ...state }).Log?.gems).toEqual({
    notifications: 4,
  });
});

test('the Log tab is called Shelf; the others keep their names', () => {
  expect(tabLabel('Log')).toBe('Shelf');
  expect(tabLabel('Me')).toBe('Me');
});

test('each tab wears the colours of what waits there, and its gems take theirs', () => {
  const badges = tabBadges({
    ...quiet,
    notices: [bloom, unlock, invite, friend, loan, meetup],
    circleUnread: 2,
    directUnread: 1,
  });
  expect(badges.Log?.kinds).toEqual(['bloom']);
  expect(badges.Events?.kinds).toEqual(['meetup']);
  expect(badges.Messages?.kinds).toEqual(['book', 'message', 'request']);
  expect(badges.Circles?.kinds).toEqual(['message', 'request']);
  // Add friend and Join a circle hold the requests; the rest stays on the tab.
  expect(badges.Messages?.gems).toEqual({ friend: 1 });
  expect(badges.Messages?.gemKinds).toEqual({ friend: ['request'] });
  expect(withoutGemCounts(badges.Messages, 1)).toMatchObject({
    count: 2,
    kinds: ['book', 'message'],
  });
  expect(badges.Circles?.gems).toEqual({ join: 1 });
  expect(withoutGemCounts(badges.Circles, 1)?.kinds).toEqual(['message']);
});

test('a tab that is off the dial leaves its colours with the bell', () => {
  const { Log } = tabBadges({
    ...quiet,
    notices: [meetup],
    onDial: ['Log', 'Me'],
  });
  expect(Log?.gemKinds).toEqual({ notifications: ['meetup'] });
});
