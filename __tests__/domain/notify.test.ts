// SPDX-License-Identifier: AGPL-3.0-or-later
import { DEFAULT_NOTIFICATIONS } from '../../src/domain/notificationPrefs';
import type { Notice, NoticeKind } from '../../src/domain/notices';
import { messagePost, requestPosts } from '../../src/domain/notify';

const base = {
  kind: 'direct' as const,
  messageId: 'm1',
  conversationId: 'demo1ana',
  senderName: 'Ana',
  circleName: null,
  text: 'Chapter four!',
  spoiler: false,
  page: 0,
  readerPage: 0,
  prefs: DEFAULT_NOTIFICATIONS,
  active: false,
  viewing: false,
};
const circle = {
  ...base,
  kind: 'circle' as const,
  conversationId: 'c1',
  circleName: 'Book Club',
};

test('a direct post is titled with the sender and opens the conversation', () => {
  expect(messagePost(base)).toEqual({
    id: 'message:m1',
    channel: 'messages',
    title: 'Ana',
    body: 'Chapter four!',
    threadId: 'direct:demo1ana',
    target: { type: 'conversation', kind: 'direct', id: 'demo1ana' },
  });
});

test('a circle post names the sender and the circle', () => {
  expect(messagePost(circle)).toMatchObject({
    channel: 'circleChats',
    title: 'Ana · Book Club',
    threadId: 'circle:c1',
    target: { type: 'conversation', kind: 'circle', id: 'c1' },
  });
});

test('a spoiler, or a page ahead of yours, never shows its text', () => {
  expect(messagePost({ ...base, spoiler: true })?.body).toBe('Spoiler');
  expect(messagePost({ ...circle, page: 90, readerPage: 40 })?.body).toBe(
    'Spoiler',
  );
  expect(messagePost({ ...circle, page: 40, readerPage: 40 })?.body).toBe(
    'Chapter four!',
  );
});

test('with previews off the text is left out', () => {
  const prefs = { ...DEFAULT_NOTIFICATIONS, previews: false };
  expect(messagePost({ ...base, prefs })?.body).toBe('New message');
});

test('each kind of message has its own switch', () => {
  const noDirect = { ...DEFAULT_NOTIFICATIONS, messages: false };
  const noCircle = { ...DEFAULT_NOTIFICATIONS, circleChats: false };
  expect(messagePost({ ...base, prefs: noDirect })).toBeNull();
  expect(messagePost({ ...circle, prefs: noDirect })).not.toBeNull();
  expect(messagePost({ ...circle, prefs: noCircle })).toBeNull();
});

test('nothing is posted for the conversation on screen', () => {
  expect(messagePost({ ...base, active: true, viewing: true })).toBeNull();
  expect(messagePost({ ...base, active: true, viewing: false })).not.toBeNull();
  // Left open, then the phone locked.
  expect(messagePost({ ...base, active: false, viewing: true })).not.toBeNull();
});

const notice = (id: string, kind: NoticeKind): Notice => ({
  id,
  kind,
  title: 'Ana',
  line: 'Would like to be friends',
  at: null,
  actionable: true,
  people: true,
  ref: { type: 'person', address: 'demo1ana' },
});

test('only new requests are posted', () => {
  const notices = [
    notice('a', 'friend_request'),
    notice('b', 'circle_invite'),
    notice('c', 'join_request'),
    notice('d', 'friend_review'),
    notice('e', 'unread'),
  ];
  const posts = requestPosts(notices, new Set(['b']), DEFAULT_NOTIFICATIONS);
  expect(posts.map(p => p.id)).toEqual(['a', 'c']);
  expect(posts[0]).toEqual({
    id: 'a',
    channel: 'requests',
    title: 'Ana',
    body: 'Would like to be friends',
    threadId: 'requests',
    target: { type: 'person', address: 'demo1ana' },
  });
  expect(
    requestPosts(notices, new Set(), {
      ...DEFAULT_NOTIFICATIONS,
      requests: false,
    }),
  ).toEqual([]);
});
