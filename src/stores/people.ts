// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * People: everyone this phone has crossed paths with, from what it already hears. Circle members
 * give names; messages and connection requests give names and times; phones seen nearby give an
 * address and a time, unless Settings says not to remember them. Nothing here leaves the phone.
 */
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import {
  clearNearby,
  deletePerson,
  listPeople,
  recordMessage,
  recordKnown,
  recordName,
  recordProfile,
  recordNear,
} from '../data/people';
import { shortAddress } from '../domain/docs';
import { cleanName, shouldRecordNear } from '../domain/people';
import type { Person } from '../domain/people';
import type { ProfileLook } from '../domain/profile';
import { useEvents } from './events';
import { earnBloom } from './bloom';
import { useIdentity } from './identity';
import { services } from './services';

export const KV_REMEMBER_NEARBY = 'people_remember_nearby';

const warn = (error: unknown) => console.warn('[people]', error);

interface PeopleState {
  people: Person[];
  loaded: boolean;
  /** Phones seen nearby are written down. On by default. */
  rememberNearby: boolean;
  refresh(): Promise<void>;
  setRememberNearby(on: boolean): Promise<void>;
  /** Forgets one person. Their messages and circles stay; they come back if you meet again. */
  forget(address: string): Promise<void>;
  /** Forgets every phone seen nearby. */
  clearNearby(): Promise<void>;
  /** Back to empty, without touching storage: Reset this phone has just wiped it. */
  reset(): void;
}

const EMPTY = { people: [], loaded: false, rememberNearby: true };

/** When each address was last written down as nearby, this launch. */
const nearWritten = new Map<string, number>();

const db = () => services().db;

export const usePeople = create<PeopleState>()((set, get) => ({
  ...EMPTY,

  async refresh() {
    const database = await db();
    const [people, remember] = await Promise.all([
      listPeople(database),
      kvGet(database, KV_REMEMBER_NEARBY),
    ]);
    set({ people, loaded: true, rememberNearby: remember !== '0' });
  },

  async setRememberNearby(on) {
    set({ rememberNearby: on });
    await kvSet(await db(), KV_REMEMBER_NEARBY, on ? '1' : '0');
  },

  async forget(address) {
    await deletePerson(await db(), address);
    nearWritten.delete(address);
    await get().refresh();
  },

  async clearNearby() {
    await clearNearby(await db());
    nearWritten.clear();
    await get().refresh();
  },

  reset() {
    nearWritten.clear();
    set(EMPTY);
  },
}));

const isMe = (address: string) => address === services().mesh.address();

/** Writes, then reloads; a burst of writes reloads once. */
let reloading: Promise<void> | null = null;
function reload(): void {
  if (reloading) return;
  reloading = Promise.resolve()
    .then(() => usePeople.getState().refresh())
    .catch(warn)
    .finally(() => {
      reloading = null;
    });
}

export async function noteNear(
  address: string,
  now = Date.now(),
): Promise<void> {
  if (isMe(address) || !usePeople.getState().rememberNearby) return;
  if (!shouldRecordNear(nearWritten.get(address), now)) return;
  nearWritten.set(address, now);
  const known = usePeople.getState().people.some(p => p.address === address);
  await recordNear(await db(), address, now);
  reload();
  // Someone new in People: paid once per address, five a day.
  if (!known) await earnBloom({ kind: 'nearby', address });
}

/**
 * A demo phone seen nearby: written down even when phones nearby are not remembered or one was
 * just written, since the demo is asked for and Reset this phone takes it away again.
 */
export async function noteDemoNear(address: string, at: number): Promise<void> {
  if (isMe(address)) return;
  await recordNear(await db(), address, at);
  reload();
}

export async function noteMessage(address: string, at: number): Promise<void> {
  if (isMe(address)) return;
  await recordMessage(await db(), address, at);
  reload();
}

/** What a circle's profile doc says of someone, beside their name. */
export interface NotedProfile {
  look: ProfileLook;
  about: string;
}

/**
 * Their name, and with a `profile` (from a circle's profile doc) their symbol, colour and About,
 * which are kept the same way and replaced whenever they change. A name never goes back to none.
 */
export async function noteProfile(
  address: string,
  name: string | null | undefined,
  now = Date.now(),
  profile?: NotedProfile,
): Promise<void> {
  const clean = cleanName(name);
  if (!clean || isMe(address)) return;
  const known = usePeople.getState().people.find(p => p.address === address);
  const same =
    known?.name === clean &&
    (!profile ||
      (known.about === profile.about &&
        known.look.symbol === profile.look.symbol &&
        known.look.colour === profile.look.colour));
  if (same) return;
  if (profile)
    await recordProfile(
      await db(),
      address,
      clean,
      profile.look,
      profile.about,
      now,
    );
  else await recordName(await db(), address, clean, now);
  reload();
}

/** A circle member: their name when it has synced, or else just that you know them. */
export async function noteMember(
  address: string,
  name: string,
  now = Date.now(),
  profile?: NotedProfile,
): Promise<void> {
  if (isMe(address)) return;
  if (name !== shortAddress(address))
    return noteProfile(address, name, now, profile);
  if (usePeople.getState().people.some(p => p.address === address)) return;
  await recordKnown(await db(), address, now);
  reload();
}

/** Registers listeners. Call once, before the mesh starts. */
export function attachPeople(): void {
  const { mesh } = services();
  usePeople.getState().refresh().catch(warn);
  mesh.on('neighbor_seen', ({ address }) => {
    noteNear(address).catch(warn);
  });
  mesh.on('chat_received', ({ sender, ts }) => {
    noteMessage(sender, ts).catch(warn);
  });
  mesh.on('connection_request', ({ from, name }) => {
    noteProfile(from, name).catch(warn);
  });
  mesh.on('connection_accepted', ({ peer, name }) => {
    noteProfile(peer, name).catch(warn);
  });
  useEvents.subscribe((state, previous) => {
    if (state.byCircle === previous.byCircle) return;
    for (const circle of Object.values(state.byCircle))
      for (const member of circle.members)
        noteMember(member.address, member.name, Date.now(), {
          look: member.look,
          about: member.about,
        }).catch(warn);
  });
  useIdentity.subscribe((state, previous) => {
    if (state.phase === 'ready' && previous.phase !== 'ready')
      usePeople.getState().refresh().catch(warn);
    if (state.phase === 'onboarding' && previous.phase !== 'onboarding')
      usePeople.getState().reset();
  });
}
