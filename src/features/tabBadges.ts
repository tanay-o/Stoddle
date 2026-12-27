// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The numbers and dots on the dial (2026-12-07). Each notification counts once, on the tab where it
 * opens. When a gem under that tab holds it, as Shelf's bell does, the number moves from the tab to
 * the gem while the tab's gems are out (`withoutGemCounts`). The ring's colours go the same way
 * (2026-12-28).
 */
import { inRingOrder, kindOf } from '../domain/friendsBar';
import type { WaitingKind } from '../domain/friendsBar';
import { noticeTab } from '../domain/notices';
import type { Notice } from '../domain/notices';

export type TabName = 'Circles' | 'Log' | 'Events' | 'Messages' | 'Me';

/** What a tab is called on screen. The Log tab is Shelf; its route keeps the old name. */
export function tabLabel(name: TabName): string {
  return name === 'Log' ? 'Shelf' : name;
}

export interface TabState {
  /** Everything waiting. Unread chat is counted from the messages themselves instead. */
  notices: Notice[];
  /** Unread chat in every circle. */
  circleUnread: number;
  /** Unread direct messages. */
  directUnread: number;
  /** The reading timer is running (not paused). */
  timerRunning: boolean;
  /** A meetup is in event mode: from 30 minutes before until it ends. */
  eventMode: boolean;
  /** The tabs with a gem on the dial. What the others hold counts on Shelf's bell. */
  onDial: TabName[];
}

export interface TabBadge {
  /** The number shown; 0 for none. */
  count: number;
  /** What a screen reader says for the number; '' for none. */
  spoken: string;
  /** What the plain dot means, or null for none. A number hides the dot. */
  dot: string | null;
  /** How much of the count each of the tab's own gems holds, by gem key. */
  gems?: Record<string, number>;
  /** The colours of its ring: each kind waiting, once. */
  kinds?: WaitingKind[];
  /** The colours that move on to each of its gems, and those that stay when they have. */
  gemKinds?: Record<string, WaitingKind[]>;
  stays?: WaitingKind[];
}

export type TabBadges = Partial<Record<TabName, TabBadge>>;

const some = (n: number, one: string, many = one) =>
  n > 0 ? `${n} ${n === 1 ? one : many}` : null;

const join = (parts: (string | null)[]) => parts.filter(Boolean).join(', ');

/** The badge or dot each tab shows, or nothing. */
export function tabBadges(state: TabState): TabBadges {
  const waiting: Record<TabName, number> = {
    Log: 0,
    Circles: 0,
    Messages: 0,
    Events: 0,
    Me: 0,
  };
  const kinds: Record<TabName, WaitingKind[]> = {
    Log: [],
    Circles: state.circleUnread > 0 ? ['message'] : [],
    Messages: state.directUnread > 0 ? ['message'] : [],
    Events: [],
    Me: [],
  };
  const onGem = { friend: 0, join: 0 };
  /** Each tab's kinds that none of its gems takes. */
  const stays = {
    Circles: [...kinds.Circles],
    Messages: [...kinds.Messages],
  };
  for (const n of state.notices) {
    if (n.kind === 'unread') continue;
    const tab = noticeTab(n);
    waiting[tab] += 1;
    kinds[tab].push(kindOf(n.kind));
    // Add friend lists friends' requests, and Join a circle its invitations.
    if (tab === 'Messages' && n.kind === 'friend_request') onGem.friend += 1;
    else if (tab === 'Circles' && n.kind === 'circle_invite') onGem.join += 1;
    else if (tab === 'Messages' || tab === 'Circles')
      stays[tab].push(kindOf(n.kind));
  }

  const tabs: Record<Exclude<TabName, 'Log'>, TabBadge> = {
    Circles: {
      count: waiting.Circles + state.circleUnread,
      spoken: join([
        some(waiting.Circles, 'request', 'requests'),
        some(state.circleUnread, 'unread'),
      ]),
      dot: null,
    },
    Messages: {
      count: waiting.Messages + state.directUnread,
      spoken: join([
        some(state.directUnread, 'unread message', 'unread messages'),
        some(waiting.Messages, 'waiting'),
      ]),
      dot: null,
    },
    Events: {
      count: waiting.Events,
      spoken: join([some(waiting.Events, 'meetup update', 'meetup updates')]),
      dot: state.eventMode ? 'meetup now' : null,
    },
    Me: {
      count: waiting.Me,
      spoken: join([some(waiting.Me, 'friend to review', 'friends to review')]),
      dot: null,
    },
  };

  const badges: TabBadges = {};
  let bell = waiting.Log;
  const bellKinds = [...kinds.Log];
  for (const name of Object.keys(tabs) as (keyof typeof tabs)[]) {
    const badge = tabs[name];
    if (!state.onDial.includes(name)) {
      bell += badge.count;
      bellKinds.push(...kinds[name]);
    } else if (badge.count > 0 || badge.dot)
      badges[name] = { ...badge, kinds: inRingOrder(kinds[name]) };
  }
  if (badges.Messages && onGem.friend > 0)
    Object.assign(badges.Messages, {
      gems: { friend: onGem.friend },
      gemKinds: { friend: ['request'] },
      stays: inRingOrder(stays.Messages),
    });
  if (badges.Circles && onGem.join > 0)
    Object.assign(badges.Circles, {
      gems: { join: onGem.join },
      gemKinds: { join: ['request'] },
      stays: inRingOrder(stays.Circles),
    });
  if (bell > 0 || state.timerRunning) {
    badges.Log = {
      count: bell,
      spoken: join([some(bell, 'waiting')]),
      dot: state.timerRunning ? 'timer running' : null,
      ...(bell > 0
        ? {
            kinds: inRingOrder(bellKinds),
            gems: { notifications: bell },
            gemKinds: { notifications: inRingOrder(bellKinds) },
            stays: [],
          }
        : null),
    };
  }
  return badges;
}

/** What a screen reader says after the tab's name; '' for nothing. */
export const spokenBadge = (badge: TabBadge | undefined): string =>
  badge ? join([badge.spoken, badge.dot]) : '';

/** A tab's badge while its gems are out, showing `onGems` of its count themselves. */
export function withoutGemCounts(
  badge: TabBadge | undefined,
  onGems: number,
): TabBadge | undefined {
  if (!badge || onGems <= 0) return badge;
  const count = Math.max(0, badge.count - onGems);
  if (count === 0 && !badge.dot) return undefined;
  return {
    count,
    spoken: join([some(count, 'waiting')]),
    dot: badge.dot,
    kinds: badge.stays ?? badge.kinds,
  };
}
