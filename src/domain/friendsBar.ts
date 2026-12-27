// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The friends bar on Messages (F28): what each person is waiting for, worked out from the notices.
 * A person's ring has a part for each kind waiting: a book, a message, a request. News that needs
 * no answer is nobody's, and stays under Waiting for you. Pure.
 */
import type { Notice, NoticeKind } from './notices';

/** What can wait, each with its own colour (`waitingColours`). A friend's ring has the first three. */
export type WaitingKind = 'book' | 'message' | 'request' | 'meetup' | 'bloom';

/** The ring's order, from the top round to the right. */
const KINDS: WaitingKind[] = ['book', 'message', 'request', 'meetup', 'bloom'];

/** Each kind once, in the ring's order. */
export const inRingOrder = (kinds: Iterable<WaitingKind>): WaitingKind[] => {
  const all = new Set(kinds);
  return KINDS.filter(kind => all.has(kind));
};

/** The kind of any notice, so the dial, its gems and Notifications colour it alike (2026-12-28). */
export function kindOf(notice: NoticeKind): WaitingKind {
  switch (notice) {
    case 'friend_request':
    case 'friend_review':
    case 'friend_new':
    case 'circle_invite':
    case 'join_request':
      return 'request';
    case 'meetup_new':
    case 'meetup_changed':
    case 'meetup_cancelled':
      return 'meetup';
    case 'unread':
      return 'message';
    case 'bloom':
    case 'unlock':
      return 'bloom';
    case 'loan_offer':
    case 'loan_giveback':
    case 'loan_accepted':
    case 'loan_returned':
      return 'book';
  }
}

/** Who a notice is from and what kind it is, or null when nobody waits for an answer. */
export function waitingOf(
  notice: Pick<Notice, 'kind' | 'ref'>,
): { from: string; kind: WaitingKind } | null {
  const { kind, ref } = notice;
  switch (ref.type) {
    case 'person':
      return kind === 'friend_request'
        ? { from: ref.address, kind: 'request' }
        : null;
    case 'invite':
    case 'join':
      return { from: ref.from, kind: 'request' };
    case 'conversation':
      if (ref.kind !== 'direct') return null;
      return kind === 'loan_offer' || kind === 'loan_giveback'
        ? { from: ref.id, kind: 'book' }
        : kind === 'unread'
        ? { from: ref.id, kind: 'message' }
        : null;
    default:
      return null;
  }
}

export interface Waiting {
  /** Each kind once, in the ring's order. */
  kinds: WaitingKind[];
  notices: Notice[];
  /** What the notices call them, for someone this phone doesn't know otherwise. */
  name: string;
}

const nameIn = ({ ref, title }: Notice): string =>
  ref.type === 'invite' || ref.type === 'join' ? ref.name : title;

/** What waits, by person, in the notices' order. Someone blocked is never there. */
export function waitingByPerson(
  notices: Notice[],
  blocked: readonly string[] = [],
): Map<string, Waiting> {
  const out = new Map<string, Waiting>();
  for (const notice of notices) {
    const each = waitingOf(notice);
    if (!each || blocked.includes(each.from)) continue;
    const before = out.get(each.from);
    out.set(each.from, {
      kinds: KINDS.filter(k => k === each.kind || before?.kinds.includes(k)),
      notices: [...(before?.notices ?? []), notice],
      name: before?.name || nameIn(notice),
    });
  }
  return out;
}

/** The bar's people, each once: those waiting, then those nearby, then the other friends. */
export function barOrder(
  waiting: Iterable<string>,
  nearby: readonly string[],
  friends: readonly string[],
): string[] {
  return [...new Set([...waiting, ...nearby, ...friends])];
}

/** A tap opens the person's page when there is something to answer, and the chat otherwise. */
export const tapOpens = (waiting: Waiting | undefined): 'page' | 'chat' =>
  waiting?.kinds.some(kind => kind !== 'message') ? 'page' : 'chat';

/** What stays under Waiting for you: people's news, and what isn't one person's. */
export const nobodysNotices = (notices: Notice[]): Notice[] =>
  notices.filter(n => n.people && waitingOf(n) === null);

const WORDS: Record<WaitingKind, [string, string]> = {
  book: ['a book', 'books'],
  message: ['a message', 'messages'],
  request: ['a request', 'requests'],
  meetup: ['a meetup', 'meetups'],
  bloom: ['Bloom', 'Bloom'],
};

/** "a book, messages and a request", for a screen reader. Empty with nothing waiting. */
export function waitingWords(waiting: Waiting | undefined): string {
  const words = (waiting?.kinds ?? []).map(kind => {
    const count = waiting!.notices.filter(
      n => waitingOf(n)?.kind === kind,
    ).length;
    return WORDS[kind][count > 1 ? 1 : 0];
  });
  return words.length < 2
    ? words.join('')
    : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}
