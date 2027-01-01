// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the phone is told when something arrives: whether to post a notification, and its words.
 * Pure: whether the app is on screen, and what it is showing, are parameters.
 */
import { hidesMessage } from './docs';
import type { NotificationPrefs } from './notificationPrefs';
import type { Notice, NoticeKind, NoticeRef } from './notices';

/** What a tap on a notification opens. */
export type NotifyTarget = NoticeRef | { type: 'log' };

export type NotifyChannel =
  | 'messages'
  | 'circleChats'
  | 'requests'
  | 'meetups'
  | 'reminder';

export interface Post {
  /** Posting the same id again replaces the first. */
  id: string;
  channel: NotifyChannel;
  title: string;
  body: string;
  /** Notifications with one thread are grouped, and cleared together. */
  threadId: string;
  target: NotifyTarget;
}

export interface IncomingMessage {
  kind: 'direct' | 'circle';
  messageId: string;
  /** The sender's address for a direct message, the circle's id for a circle's. */
  conversationId: string;
  senderName: string;
  circleName: string | null;
  text: string;
  spoiler: boolean;
  page: number;
  readerPage: number;
  prefs: NotificationPrefs;
  /** The app is on screen. */
  active: boolean;
  /** Its conversation is the one open. */
  viewing: boolean;
}

export const threadOf = (kind: 'direct' | 'circle', id: string): string =>
  `${kind}:${id}`;

/** The notification for a message, or null when none should be posted. */
export function messagePost(message: IncomingMessage): Post | null {
  const { kind, prefs, conversationId } = message;
  const wanted = kind === 'direct' ? prefs.messages : prefs.circleChats;
  if (!wanted || (message.active && message.viewing)) return null;
  // A lock screen must not give away what the chat itself would keep hidden.
  const hidden =
    kind === 'direct'
      ? message.spoiler
      : hidesMessage(message, message.readerPage);
  return {
    id: `message:${message.messageId}`,
    channel: kind === 'direct' ? 'messages' : 'circleChats',
    title: message.circleName
      ? `${message.senderName} · ${message.circleName}`
      : message.senderName,
    body: !prefs.previews ? 'New message' : hidden ? 'Spoiler' : message.text,
    threadId: threadOf(kind, conversationId),
    target: { type: 'conversation', kind, id: conversationId },
  };
}

const REQUESTS: ReadonlySet<NoticeKind> = new Set([
  'friend_request',
  'circle_invite',
  'join_request',
  // 2026-12-05: a friend saying yes, and each loan step.
  'friend_new',
  'loan_offer',
  'loan_giveback',
  'loan_accepted',
  'loan_returned',
  // 2026-12-30: a member suggests a book to a circle you run (F18).
  'book_suggestion',
]);

export const isRequest = (notice: Notice): boolean =>
  REQUESTS.has(notice.kind);

/** Friend requests, circle invites, people asking to join and suggested books not in `known`. */
export function requestPosts(
  notices: Notice[],
  known: ReadonlySet<string>,
  prefs: NotificationPrefs,
): Post[] {
  if (!prefs.requests) return [];
  return notices
    .filter(n => isRequest(n) && !known.has(n.id))
    .map(n => ({
      id: n.id,
      channel: 'requests',
      title: n.title,
      body: n.line,
      threadId: 'requests',
      target: n.ref,
    }));
}
