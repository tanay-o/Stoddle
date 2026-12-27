// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Friends (0.10.0): people you add in person for a number of days. The two phones agree through
 * small signals sent as direct messages (`decodeFriendSignal`), which never show as chat. When the
 * time is up the friendship lapses; renewing needs you together again. Each friend knows one of
 * your profiles and gets its card whenever it changes.
 */
import { AppState } from 'react-native';
import { create } from 'zustand';

import { isBlocked, saveIncomingDirect } from '../data/direct';
import { deleteFriend, listFriends, upsertFriend } from '../data/friends';
import {
  decodeFriendSignal,
  dueForReview,
  encodeFriendSignal,
  friendState,
  lapsesAt,
  renewed,
} from '../domain/friends';
import type { Friend, FriendSignal, FriendState } from '../domain/friends';
import { cardToFields, fieldsToCard, shareCard } from '../domain/shareCard';
import { decodeLoanSignal } from '../domain/loans';
import type { IncomingDirect } from '../mesh/MeshService';
import { handleLoanSignal } from './loans';
import { useIdentity } from './identity';
import { noteProfile } from './people';
import { onProfileChanged } from './profileSync';
import { useProfiles } from './profiles';
import { askToNotify } from './notifyPermission';
import { services } from './services';

const warn = (error: unknown) => console.warn('[friends]', error);

interface FriendsState {
  friends: Friend[];
  /** Active friends due for review: the badge on Me. */
  reviewDue: number;
  load(now?: number): Promise<void>;
  ask(address: string, profileId: string, days: number): Promise<void>;
  accept(address: string, profileId: string): Promise<void>;
  decline(address: string): Promise<void>;
  /** Takes back a request nobody has answered yet; their phone forgets it too. */
  takeBack(address: string): Promise<void>;
  renew(address: string, days: number): Promise<void>;
  keep(address: string, now?: number): Promise<void>;
  end(address: string): Promise<void>;
  stateOf(address: string): FriendState | null;
  reset(): void;
}

const EMPTY = { friends: [] as Friend[], reviewDue: 0 };

export function myCard(profileId: string): Record<string, string> {
  const profiles = useProfiles.getState();
  const profile =
    profiles.profiles.find(p => p.id === profileId) ?? profiles.active();
  if (!profile) return {};
  return cardToFields(shareCard(profile, profiles.versions[profile.id] ?? []));
}

async function send(address: string, signal: FriendSignal): Promise<void> {
  await services().mesh.sendDirect(
    address,
    encodeFriendSignal(signal),
    undefined,
    'high',
  );
}

async function find(address: string): Promise<Friend | null> {
  const all = await listFriends(await services().db);
  return all.find(f => f.address === address) ?? null;
}

async function save(f: Friend): Promise<void> {
  await upsertFriend(await services().db, f);
}

export const useFriends = create<FriendsState>()((set, get) => ({
  ...EMPTY,

  async load(now = Date.now()) {
    const stored = await listFriends(await services().db);
    const friends = stored.map(f => ({ ...f, state: friendState(f, now) }));
    set({
      friends,
      reviewDue: friends.filter(f => dueForReview(f, now)).length,
    });
  },

  async ask(address, profileId, days) {
    const now = Date.now();
    const known = await find(address);
    await save({
      address,
      profileId,
      days,
      since: now,
      lapsesAt: lapsesAt(now, days),
      lastReviewed: now,
      state: 'pending_out',
      card: known?.card ?? null,
    });
    await get().load();
    await send(address, {
      rc: 'friend',
      t: 'ask',
      days,
      card: myCard(profileId),
    });
    askToNotify();
  },

  async accept(address, profileId) {
    const known = await find(address);
    if (!known || known.state !== 'pending_in') return;
    const now = Date.now();
    await save({ ...renewed(known, known.days, now), profileId });
    await get().load();
    await send(address, {
      rc: 'friend',
      t: 'yes',
      days: known.days,
      card: myCard(profileId),
    });
  },

  async decline(address) {
    await deleteFriend(await services().db, address);
    await get().load();
    await send(address, { rc: 'friend', t: 'no' });
  },

  async takeBack(address) {
    if (get().stateOf(address) === 'pending_out') await get().decline(address);
  },

  async renew(address, days) {
    const known = await find(address);
    if (!known) return;
    await save(renewed(known, days, Date.now()));
    await get().load();
    await send(address, { rc: 'friend', t: 'renew', days });
  },

  async keep(address, now = Date.now()) {
    const known = await find(address);
    if (!known) return;
    await save({ ...known, lastReviewed: now });
    await get().load(now);
  },

  async end(address) {
    await deleteFriend(await services().db, address);
    await get().load();
    await send(address, { rc: 'friend', t: 'end' });
  },

  stateOf(address) {
    return get().friends.find(f => f.address === address)?.state ?? null;
  },

  reset() {
    set({ ...EMPTY });
  },
}));

function noteCard(
  address: string,
  fields: Record<string, string>,
  at: number,
): void {
  const card = fieldsToCard(fields);
  noteProfile(address, card.name, at, {
    look: { symbol: card.symbol, colour: card.colour },
    about: card.about ?? '',
  }).catch(warn);
}

/** What a friend signal from `from` does on this phone. */
export async function handleFriendSignal(
  from: string,
  s: FriendSignal,
  at: number,
): Promise<void> {
  const known = await find(from);
  switch (s.t) {
    case 'ask': {
      noteCard(from, s.card, at);
      if (known?.state === 'pending_out') {
        // Both asked: it starts now, for the days I chose.
        await save({
          ...renewed(known, known.days, at),
          card: fieldsToCard(s.card),
        });
        await send(from, {
          rc: 'friend',
          t: 'yes',
          days: known.days,
          card: myCard(known.profileId),
        });
        break;
      }
      const profileId =
        known?.profileId ?? useProfiles.getState().active()?.id ?? '';
      await save({
        address: from,
        profileId,
        days: s.days,
        since: at,
        lapsesAt: lapsesAt(at, s.days),
        lastReviewed: at,
        state: 'pending_in',
        card: fieldsToCard(s.card),
      });
      break;
    }
    case 'yes':
      if (known?.state !== 'pending_out') return;
      noteCard(from, s.card, at);
      await save({ ...renewed(known, s.days, at), card: fieldsToCard(s.card) });
      break;
    case 'no':
    case 'end':
      if (!known) return;
      await deleteFriend(await services().db, from);
      break;
    case 'card':
      if (!known) return;
      noteCard(from, s.card, at);
      await save({ ...known, card: fieldsToCard(s.card) });
      break;
    case 'renew':
      if (
        !known ||
        known.state === 'pending_in' ||
        known.state === 'pending_out'
      )
        return;
      await save(renewed(known, s.days, at));
      break;
  }
  await useFriends.getState().load();
}

/**
 * Every direct message that reaches this phone comes here first. A friend signal is handled and
 * never stored as chat (resolves false); anything else is stored as before.
 */
export async function persistIncomingDirect(
  direct: IncomingDirect,
): Promise<boolean> {
  const loan = decodeLoanSignal(direct.body);
  if (loan) {
    if (await isBlocked(await services().db, direct.sender)) return false;
    await handleLoanSignal(direct.sender, loan, direct.ts).catch(warn);
    return false;
  }
  const signal = decodeFriendSignal(direct.body);
  if (!signal) return saveIncomingDirect(await services().db, direct);
  if (await isBlocked(await services().db, direct.sender)) return false;
  await handleFriendSignal(direct.sender, signal, direct.ts).catch(warn);
  return false;
}

/** Sends a profile's new card to the active friends who know it. */
async function sendCards(profileId: string): Promise<void> {
  const now = Date.now();
  const card = myCard(profileId);
  for (const f of await listFriends(await services().db)) {
    if (f.profileId !== profileId || friendState(f, now) !== 'active') continue;
    await send(f.address, { rc: 'friend', t: 'card', card }).catch(warn);
  }
}

let attached = false;

/** Call once, before the mesh starts. */
export function attachFriends(): void {
  if (attached) return;
  attached = true;
  onProfileChanged(sendCards);
  const load = () => {
    if (useIdentity.getState().phase === 'ready')
      useFriends.getState().load().catch(warn);
  };
  load();
  useIdentity.subscribe((now, previous) => {
    if (now.phase === 'ready' && previous.phase !== 'ready') load();
    if (now.phase === 'onboarding' && previous.phase !== 'onboarding')
      useFriends.getState().reset();
  });
  // Coming back to the app may find a friendship that has lapsed meanwhile.
  AppState.addEventListener('change', next => {
    if (next === 'active') load();
  });
}
