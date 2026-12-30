// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Notices (0.12.0): one list of what is waiting for you, for the bell on Log and the "Waiting for
 * you" part of People. Built from what the phone already knows: friend requests and reviews,
 * circle invites and join requests, meetups that are new, changed or cancelled, unread
 * conversations, and Bloom earned or spent on covers. Actionable notices (accept, decline, review)
 * stay until acted on; the others go once seen. Pure: `now` and what was seen are parameters.
 */
import type { BloomRow } from './bloom';
import { dueForReview, friendState } from './friends';
import type { Friend } from './friends';
import type { Gem } from './gems';
import type { Loan } from './loans';
import type { BookSuggestion } from './bookSuggestions';
import type { CircleEvent } from './types';

export type NoticeKind =
  | 'friend_request'
  | 'friend_review'
  | 'friend_new'
  | 'circle_invite'
  | 'join_request'
  | 'meetup_new'
  | 'meetup_changed'
  | 'meetup_cancelled'
  | 'unread'
  | 'bloom'
  | 'unlock'
  | 'loan_offer'
  | 'loan_giveback'
  | 'loan_accepted'
  | 'loan_returned'
  | 'book_suggestion';

/** What a notice points at, so a tap or its buttons can act. */
export type NoticeRef =
  | { type: 'person'; address: string }
  | { type: 'invite'; from: string; name: string; circleName: string }
  | {
      type: 'join';
      from: string;
      name: string;
      circleId: string;
      circleName: string;
    }
  | { type: 'meetup'; circleId: string; eventId: string; known: string }
  | { type: 'conversation'; kind: 'circle' | 'direct'; id: string }
  | { type: 'bloom' }
  | { type: 'suggestion'; from: string; circleId: string; id: string };

export interface Notice {
  id: string;
  kind: NoticeKind;
  title: string;
  line: string;
  /** When it happened, when known. */
  at: number | null;
  /** Has buttons (Accept, Decline, Review) and stays until acted on. */
  actionable: boolean;
  /** About a person or a circle: shown in People's "Waiting for you" as well as the bell. */
  people: boolean;
  ref: NoticeRef;
}

export interface NoticeFacts {
  me: string | null;
  now: number;
  friends: Friend[];
  invites: { from: string; name: string; circleName: string }[];
  joins: { from: string; name: string; circleId: string; circleName: string }[];
  circles: {
    circleId: string;
    circleName: string;
    events: CircleEvent[];
    myRole?: 'admin' | 'member' | null;
    suggestions?: BookSuggestion[];
  }[];
  conversations: {
    kind: 'circle' | 'direct';
    id: string;
    title: string | null;
    last: string | null;
    ts: number | null;
    unread: number;
    spoiler: boolean;
  }[];
  bloom: BloomRow[];
  /** Loans with friends (2026-12-05); none when left out. */
  loans?: Loan[];
  /** Ids of notices already seen, and `known` keys of meetups seen before. */
  seen: ReadonlySet<string>;
  /**
   * When notices began on this phone: friendships and Bloom from before then are not news, so the
   * first launch of 0.12.0 doesn't fill the bell with old things.
   */
  since?: number;
  nameOf(address: string): string;
}

/** Bloom older than this is not news. */
export const BLOOM_NEWS_MS = 7 * 86_400_000;

/** What makes a meetup worth telling you about again; part of its notice's id. */
export function meetupFingerprint(event: CircleEvent): string {
  return [
    encodeURIComponent(event.title),
    encodeURIComponent(event.place),
    event.startsAt,
    event.endsAt,
    event.cancelled ? 1 : 0,
  ].join('|');
}

/** The key saying this meetup has been seen in some version. */
export const meetupKnownKey = (circleId: string, eventId: string): string =>
  `meetup-known:${circleId}:${eventId}`;

function friendNotices(facts: NoticeFacts): Notice[] {
  const out: Notice[] = [];
  for (const f of facts.friends) {
    const state = friendState(f, facts.now);
    const name = f.card?.name || facts.nameOf(f.address);
    if (state === 'pending_in') {
      out.push({
        id: `friend-ask:${f.address}`,
        kind: 'friend_request',
        title: name,
        line: 'Would like to be friends',
        at: f.since || null,
        actionable: true,
        people: true,
        ref: { type: 'person', address: f.address },
      });
    } else if (dueForReview(f, facts.now)) {
      out.push({
        id: `friend-review:${f.address}:${f.lastReviewed}`,
        kind: 'friend_review',
        title: name,
        line: 'Still reading together? Keep or let go',
        at: null,
        actionable: true,
        people: true,
        ref: { type: 'person', address: f.address },
      });
    } else if (state === 'active') {
      out.push({
        id: `friend-new:${f.address}:${f.since}`,
        kind: 'friend_new',
        title: name,
        line: "You're friends now",
        at: f.since,
        actionable: false,
        people: true,
        ref: { type: 'person', address: f.address },
      });
    }
  }
  return out;
}

function circleNotices(facts: NoticeFacts): Notice[] {
  return [
    ...facts.invites.map(
      (r): Notice => ({
        id: `invite:${r.from}:${r.circleName}`,
        kind: 'circle_invite',
        title: r.circleName || 'A circle',
        line: `${r.name || facts.nameOf(r.from)} invited you`,
        at: null,
        actionable: true,
        people: true,
        ref: { type: 'invite', ...r },
      }),
    ),
    ...facts.joins.map(
      (r): Notice => ({
        id: `join:${r.from}:${r.circleId}`,
        kind: 'join_request',
        title: r.name || facts.nameOf(r.from),
        line: `Would like to join ${r.circleName}`,
        at: null,
        actionable: true,
        people: true,
        ref: { type: 'join', ...r },
      }),
    ),
  ];
}

/** Books members suggest wait for the circle's admins, in the circle (F18). */
function suggestionNotices(facts: NoticeFacts): Notice[] {
  return facts.circles
    .filter(circle => circle.myRole === 'admin')
    .flatMap(({ circleId, suggestions = [] }) =>
      suggestions
        .filter(s => s.state === 'waiting' && s.by !== facts.me)
        .map(
          (s): Notice => ({
            id: `suggestion:${circleId}:${s.id}`,
            kind: 'book_suggestion',
            title: s.book.title,
            line: `Suggested by ${s.name || facts.nameOf(s.by)}`,
            at: s.at,
            actionable: true,
            people: false,
            ref: { type: 'suggestion', from: s.by, circleId, id: s.id },
          }),
        ),
    );
}

function meetupNotices(facts: NoticeFacts): Notice[] {
  const out: Notice[] = [];
  for (const circle of facts.circles) {
    for (const event of circle.events) {
      // Your own meetups aren't news to you, and past ones are over.
      if (event.hostAddress === facts.me) continue;
      if (event.endsAt < facts.now && !event.recurrence) continue;
      const known = meetupKnownKey(circle.circleId, event.id);
      const kind: NoticeKind = event.cancelled
        ? 'meetup_cancelled'
        : facts.seen.has(known)
        ? 'meetup_changed'
        : 'meetup_new';
      out.push({
        id: `meetup:${circle.circleId}:${event.id}:${meetupFingerprint(event)}`,
        kind,
        title: event.title,
        line:
          kind === 'meetup_cancelled'
            ? `Cancelled · ${circle.circleName}`
            : kind === 'meetup_changed'
            ? `Changed · ${circle.circleName}`
            : `New meetup · ${circle.circleName}`,
        at: event.startsAt,
        actionable: false,
        people: true,
        ref: {
          type: 'meetup',
          circleId: circle.circleId,
          eventId: event.id,
          known,
        },
      });
    }
  }
  return out;
}

function unreadNotices(facts: NoticeFacts): Notice[] {
  return facts.conversations
    .filter(c => c.unread > 0 && c.ts !== null)
    .map(c => ({
      id: `unread:${c.kind}:${c.id}:${c.ts}`,
      kind: 'unread' as const,
      title: c.title ?? facts.nameOf(c.id),
      line: c.spoiler
        ? 'Spoiler'
        : c.unread > 1
        ? `${c.unread} new messages`
        : c.last ?? '',
      at: c.ts ?? 0,
      actionable: false,
      people: false,
      ref: { type: 'conversation' as const, kind: c.kind, id: c.id },
    }));
}

function bloomNotices(facts: NoticeFacts): Notice[] {
  const recent = facts.bloom.filter(
    r => r.kind !== 'demo' && facts.now - r.createdAt <= BLOOM_NEWS_MS,
  );
  const out: Notice[] = recent
    .filter(r => r.kind === 'unlock')
    .map(r => ({
      id: `unlock:${r.key}`,
      kind: 'unlock' as const,
      title: 'New cover opened',
      line: `${-r.amount} Bloom`,
      at: r.createdAt,
      actionable: false,
      people: false,
      ref: { type: 'bloom' as const },
    }));
  const byDay = new Map<string, BloomRow[]>();
  for (const r of recent)
    if (r.amount > 0) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r]);
  for (const [day, rows] of byDay) {
    const total = rows.reduce((sum, r) => sum + r.amount, 0);
    const latest = Math.max(...rows.map(r => r.createdAt));
    out.push({
      id: `bloom:${day}:${latest}`,
      kind: 'bloom',
      title: `+${total} Bloom`,
      line: rows.length > 1 ? `${rows.length} things you did` : 'Earned',
      at: latest,
      actionable: false,
      people: false,
      ref: { type: 'bloom' },
    });
  }
  return out;
}

/**
 * Lending (2026-12-05): an offer to you and a book being given back to you wait for your answer
 * in the friend's conversation; a friend taking your book, and your giving one back being
 * confirmed, are news.
 */
function loanNotices(facts: NoticeFacts): Notice[] {
  const out: Notice[] = [];
  for (const loan of facts.loans ?? []) {
    const address = loan.peer.address;
    if (loan.restored || !address) continue;
    const base = {
      title: loan.peer.name || facts.nameOf(address),
      people: true,
      ref: {
        type: 'conversation' as const,
        kind: 'direct' as const,
        id: address,
      },
    };
    const book = loan.edition.title;
    if (loan.role === 'borrower' && loan.state === 'offered')
      out.push({
        ...base,
        id: `loan-offer:${loan.id}`,
        kind: 'loan_offer',
        line: `Would like to lend you ${book}`,
        at: loan.createdAt,
        actionable: true,
      });
    else if (loan.role === 'lender' && loan.state === 'giving_back')
      out.push({
        ...base,
        id: `loan-giveback:${loan.id}`,
        kind: 'loan_giveback',
        line: `Is giving back ${book}`,
        at: null,
        actionable: true,
      });
    else if (loan.role === 'lender' && loan.state === 'active')
      out.push({
        ...base,
        id: `loan-accepted:${loan.id}`,
        kind: 'loan_accepted',
        line: `Has your copy of ${book}. It's on Lent until it is back`,
        at: loan.createdAt,
        actionable: false,
      });
    else if (loan.role === 'borrower' && loan.state === 'returned')
      out.push({
        ...base,
        id: `loan-returned:${loan.id}`,
        kind: 'loan_returned',
        line: `Has ${book} back`,
        at: loan.closedAt,
        actionable: false,
      });
  }
  return out;
}

/**
 * Everything waiting, actionable first, then newest first. Seen notices that need nothing from you
 * are left out.
 */
export function buildNotices(facts: NoticeFacts): Notice[] {
  return [
    ...friendNotices(facts),
    ...circleNotices(facts),
    ...suggestionNotices(facts),
    ...meetupNotices(facts),
    ...unreadNotices(facts),
    ...bloomNotices(facts),
    ...loanNotices(facts),
  ]
    .filter(n => n.actionable || !facts.seen.has(n.id))
    .filter(
      n =>
        n.actionable ||
        facts.since === undefined ||
        !(
          n.kind === 'friend_new' ||
          n.kind === 'bloom' ||
          n.kind === 'unlock' ||
          n.kind === 'loan_accepted' ||
          n.kind === 'loan_returned'
        ) ||
        (n.at ?? facts.now) >= facts.since,
    )
    .sort(
      (a, b) =>
        Number(b.actionable) - Number(a.actionable) ||
        (b.at ?? facts.now) - (a.at ?? facts.now) ||
        a.id.localeCompare(b.id),
    );
}

/** The ids to remember once these notices have been seen; meetups also record that they're known. */
export function seenIds(notices: Notice[]): string[] {
  return notices.flatMap(n =>
    n.actionable ? [] : n.ref.type === 'meetup' ? [n.id, n.ref.known] : [n.id],
  );
}

/** The tab a notice opens in (`openNotice`): the one gem on the dial that counts it. */
export function noticeTab({
  kind,
  ref,
}: Pick<Notice, 'kind' | 'ref'>): Gem['route'] {
  switch (ref.type) {
    case 'person':
      return kind === 'friend_review' ? 'Me' : 'Messages';
    case 'invite':
    case 'join':
    case 'suggestion':
      return 'Circles';
    case 'meetup':
      return 'Events';
    case 'conversation':
      return ref.kind === 'direct' ? 'Messages' : 'Circles';
    case 'bloom':
      return 'Log';
  }
}
