// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Notices (0.12.0): what is waiting for you, built from the other stores by `domain/notices.ts`,
 * for the bell on Log and People's "Waiting for you". Acting on a notice in one place clears it in
 * the other, since both read this one list. What was seen is kept on this phone.
 */
import { useMemo } from 'react';
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import { listSeenNotices, markNoticesSeen } from '../data/notices';
import { shortAddress } from '../domain/docs';
import { buildNotices, seenIds } from '../domain/notices';
import type { Notice, NoticeRef } from '../domain/notices';
import { knownName } from '../domain/people';
import { useBloom } from './bloom';
import { useCircles } from './circles';
import { useDirect } from './direct';
import { useEvents } from './events';
import { useFriends } from './friends';
import { useIdentity } from './identity';
import { useLoans } from './loans';
import { usePeople } from './people';
import { useProfiles } from './profiles';
import { services } from './services';
import { addSuggestion, declineSuggestion } from './suggestions';

export const KV_NOTICES_SINCE = 'notices_since';

const warn = (error: unknown) => console.warn('[notices]', error);

interface NoticesState {
  seen: ReadonlySet<string>;
  since: number | undefined;
  load(now?: number): Promise<void>;
  markSeen(notices: Notice[]): Promise<void>;
}

export const useNoticeState = create<NoticesState>()((set, get) => ({
  seen: new Set(),
  since: undefined,

  async load(now = Date.now()) {
    const db = await services().db;
    const [seen, since] = await Promise.all([
      listSeenNotices(db),
      kvGet(db, KV_NOTICES_SINCE),
    ]);
    let start = since ? Number(since) : NaN;
    if (!Number.isFinite(start)) {
      start = now;
      await kvSet(db, KV_NOTICES_SINCE, String(start));
    }
    set({ seen: new Set(seen), since: start });
  },

  async markSeen(notices) {
    const ids = seenIds(notices).filter(id => !get().seen.has(id));
    if (ids.length === 0) return;
    set(state => ({ seen: new Set([...state.seen, ...ids]) }));
    await markNoticesSeen(await services().db, ids, Date.now());
  },
}));

interface NoticeSources {
  me: string | null;
  friends: ReturnType<typeof useFriends.getState>['friends'];
  invites: ReturnType<typeof useCircles.getState>['requests'];
  joins: ReturnType<typeof useCircles.getState>['joinRequests'];
  byCircle: ReturnType<typeof useEvents.getState>['byCircle'];
  inbox: ReturnType<typeof useDirect.getState>['inbox'];
  blocked: string[];
  bloom: ReturnType<typeof useBloom.getState>['rows'];
  loans: ReturnType<typeof useLoans.getState>['loans'];
  people: ReturnType<typeof usePeople.getState>['people'];
  seen: ReadonlySet<string>;
  since: number | undefined;
}

function noticesFrom(from: NoticeSources, now: number): Notice[] {
  const { blocked } = from;
  const names = new Map(from.people.map(p => [p.address, knownName(p)]));
  return buildNotices({
    me: from.me,
    now,
    friends: from.friends,
    invites: from.invites.filter(r => !blocked.includes(r.from)),
    joins: from.joins.filter(r => !blocked.includes(r.from)),
    circles: Object.values(from.byCircle).map(circle => ({
      ...circle,
      suggestions: circle.suggestions?.filter(s => !blocked.includes(s.by)),
    })),
    conversations: from.inbox,
    bloom: from.bloom,
    loans: from.loans,
    seen: from.seen,
    since: from.since,
    nameOf: address => names.get(address) ?? shortAddress(address),
  });
}

/** Every notice waiting at this moment, for code outside React (notifications). */
export function noticesNow(now: number): Notice[] {
  return noticesFrom(
    {
      me: useIdentity.getState().address,
      friends: useFriends.getState().friends,
      invites: useCircles.getState().requests,
      joins: useCircles.getState().joinRequests,
      byCircle: useEvents.getState().byCircle,
      inbox: useDirect.getState().inbox,
      blocked: useDirect.getState().blocked,
      bloom: useBloom.getState().rows,
      loans: useLoans.getState().loans,
      people: usePeople.getState().people,
      seen: useNoticeState.getState().seen,
      since: useNoticeState.getState().since,
    },
    now,
  );
}

/** Every notice waiting now, actionable first. */
export function useNotices(): Notice[] {
  const me = useIdentity(state => state.address);
  const friends = useFriends(state => state.friends);
  const invites = useCircles(state => state.requests);
  const joins = useCircles(state => state.joinRequests);
  const byCircle = useEvents(state => state.byCircle);
  const inbox = useDirect(state => state.inbox);
  const blocked = useDirect(state => state.blocked);
  const bloom = useBloom(state => state.rows);
  const loans = useLoans(state => state.loans);
  const people = usePeople(state => state.people);
  const seen = useNoticeState(state => state.seen);
  const since = useNoticeState(state => state.since);
  // A minute is fine-grained enough for "past" meetups and Bloom news.
  const minute = Math.floor(Date.now() / 60_000);

  return useMemo(
    () =>
      noticesFrom(
        {
          me,
          friends,
          invites,
          joins,
          byCircle,
          inbox,
          blocked,
          bloom,
          loans,
          people,
          seen,
          since,
        },
        minute * 60_000,
      ),
    [
      me,
      friends,
      invites,
      joins,
      byCircle,
      inbox,
      blocked,
      bloom,
      loans,
      people,
      seen,
      since,
      minute,
    ],
  );
}

const inviteOf = (ref: Extract<NoticeRef, { type: 'invite' }>) => ({
  from: ref.from,
  name: ref.name,
  circleName: ref.circleName,
});
const joinOf = (ref: Extract<NoticeRef, { type: 'join' }>) => ({
  from: ref.from,
  name: ref.name,
  circleId: ref.circleId,
  circleName: ref.circleName,
});

/** Accept: a friend request, a circle invite, someone asking to join, or a suggested book. */
export async function acceptNotice(notice: Notice): Promise<void> {
  const { ref } = notice;
  if (ref.type === 'invite')
    return useCircles.getState().acceptRequest(inviteOf(ref));
  if (ref.type === 'join') return useCircles.getState().acceptJoin(joinOf(ref));
  if (ref.type === 'suggestion') {
    await addSuggestion(ref.circleId, ref.id);
    return;
  }
  if (ref.type === 'person' && notice.kind === 'friend_request') {
    const friend = useFriends
      .getState()
      .friends.find(f => f.address === ref.address);
    await useFriends
      .getState()
      .accept(
        ref.address,
        friend?.profileId || useProfiles.getState().activeId || '',
      );
  }
}

/** Decline: a friend request, a circle invite, someone asking to join, or a suggested book. */
export async function declineNotice(notice: Notice): Promise<void> {
  const { ref } = notice;
  if (ref.type === 'invite')
    return useCircles.getState().declineRequest(inviteOf(ref));
  if (ref.type === 'join')
    return useCircles.getState().declineJoin(joinOf(ref));
  if (ref.type === 'suggestion')
    return declineSuggestion(ref.circleId, ref.id);
  if (ref.type === 'person' && notice.kind === 'friend_request')
    await useFriends.getState().decline(ref.address);
}

let attached = false;

/** Call once at start: loads what was seen, and again after Reset this phone. */
export function attachNotices(): void {
  if (attached) return;
  attached = true;
  useNoticeState.getState().load().catch(warn);
  useIdentity.subscribe((state, previous) => {
    if (state.phase === 'ready' && previous.phase !== 'ready')
      useNoticeState.getState().load().catch(warn);
  });
}
