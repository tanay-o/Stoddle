// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Visible nearby (0.12.0; see `domain/hello.ts`). Off, the phone is hidden too: others can't find it
 * (2026-12-28). Off until setup's switch or Settings says on, so a
 * phone set up before 1.2 stays as it was. While it is on, each phone that
 * comes into range and doesn't know you yet (no friendship, no shared circle, not blocked) gets
 * one hello every ten minutes at most, said again until it arrives (1.2), and one in answer to theirs (1.2): the chosen profile's name,
 * emoji and colour. Hellos from
 * others are kept only while yours is on, and forgotten when you switch it off.
 */
import { create } from 'zustand';

import { isBlocked } from '../data/direct';
import { kvGet, kvSet } from '../data/kv';
import { clearHellos, recordHello } from '../data/people';
import { friendState } from '../domain/friends';
import {
  HELLO_MAX_AGE_MS,
  decodeHello,
  encodeHello,
  isHello,
  shouldSayHello,
} from '../domain/hello';
import type { IncomingDirect } from '../mesh/MeshService';
import { useDirect } from './direct';
import { useEvents } from './events';
import { useFriends } from './friends';
import { useIdentity } from './identity';
import { useNearby } from './nearby';
import { usePeople } from './people';
import { useProfiles } from './profiles';
import { services } from './services';

export const KV_VISIBLE_NEARBY = 'nearby_visible';
/** Set once the reader has chosen, in setup, in Settings or when first asked. */
export const KV_VISIBLE_CHOSEN = 'nearby_visible_chosen';
export const KV_VISIBLE_PROFILE = 'nearby_visible_profile';

const warn = (error: unknown) => console.warn('[hello]', error);

interface HelloState {
  visible: boolean;
  /** Whether they have chosen since hiding came, so the first Start sync needn't ask. */
  chosen: boolean;
  /** The profile hellos carry; null for the active one. */
  profileId: string | null;
  load(): Promise<void>;
  setVisible(on: boolean): Promise<void>;
  /** Reset settings: hidden, and the next first Start sync asks again. */
  unchoose(): Promise<void>;
  setProfile(id: string): Promise<void>;
  /** Hellos carry the active profile again. */
  followActiveProfile(): Promise<void>;
  /** Back to off, without saving: Reset this phone has just wiped storage. */
  forget(): void;
}

/** When each phone was last greeted, this launch. */
const greeted = new Map<string, number>();
/** A hello that hasn't arrived by now goes again, while that phone is still near. */
export const HELLO_AGAIN_MS = 30_000;
/** How often one hello sets out before it waits for its next turn. */
const HELLO_TRIES = 5;
interface Unheard {
  /** The SDK's id; '' until it answers. */
  id: string;
  tries: number;
  timer: ReturnType<typeof setTimeout>;
}
/** Hellos sent and not known to have arrived, by phone. */
const unheard = new Map<string, Unheard>();

function arrived(address: string): void {
  clearTimeout(unheard.get(address)?.timer);
  unheard.delete(address);
}

function forgetUnheard(): void {
  for (const address of [...unheard.keys()]) arrived(address);
}

/** Says it again: the SDK taking a hello doesn't mean the other phone got it. */
async function sayItAgain(address: string): Promise<void> {
  const last = unheard.get(address);
  if (!last) return;
  if (
    last.tries >= HELLO_TRIES ||
    !useNearby.getState().present.includes(address)
  ) {
    arrived(address);
    // Met again, it is due at once.
    greeted.delete(address);
    return;
  }
  greeted.delete(address);
  await sayHello(address);
}

/** When each phone's hello was last answered, this launch. */
const answered = new Map<string, number>();

const db = () => services().db;

export const useHello = create<HelloState>()((set, get) => ({
  visible: false,
  chosen: false,
  profileId: null,

  async load() {
    const database = await db();
    const [visible, chosen, profileId] = await Promise.all([
      kvGet(database, KV_VISIBLE_NEARBY),
      kvGet(database, KV_VISIBLE_CHOSEN),
      kvGet(database, KV_VISIBLE_PROFILE),
    ]);
    set({
      visible: visible === '1',
      chosen: chosen === '1',
      profileId: profileId || null,
    });
    await services().mesh.setVisible(visible === '1');
  },

  async setVisible(on) {
    set({ visible: on, chosen: true });
    if (!on) forgetUnheard();
    await services().mesh.setVisible(on);
    await kvSet(await db(), KV_VISIBLE_NEARBY, on ? '1' : '0');
    await kvSet(await db(), KV_VISIBLE_CHOSEN, '1');
    greeted.clear();
    if (on) {
      for (const address of useNearby.getState().present)
        await sayHello(address).catch(warn);
    } else {
      await clearHellos(await db());
      await usePeople.getState().refresh();
    }
  },

  async unchoose() {
    await get().setVisible(false);
    set({ chosen: false });
    await kvSet(await db(), KV_VISIBLE_CHOSEN, '');
  },

  async setProfile(id) {
    set({ profileId: id });
    await kvSet(await db(), KV_VISIBLE_PROFILE, id);
    if (!get().visible) return;
    greeted.clear();
    for (const address of useNearby.getState().present)
      await sayHello(address).catch(warn);
  },

  async followActiveProfile() {
    set({ profileId: null });
    await kvSet(await db(), KV_VISIBLE_PROFILE, '');
  },

  forget() {
    greeted.clear();
    answered.clear();
    forgetUnheard();
    set({ visible: false, chosen: false, profileId: null });
    services().mesh.setVisible(false).catch(warn);
  },
}));

/** The profile hellos carry: the chosen one while it exists, else the active one. */
function helloProfile() {
  const { profiles, activeId } = useProfiles.getState();
  const chosen = useHello.getState().profileId;
  return (
    profiles.find(p => p.id === chosen) ??
    profiles.find(p => p.id === activeId) ??
    profiles[0] ??
    null
  );
}

/** Someone who already sees one of your cards: a friend (or asked to be) or a circle mate. */
function knowsYou(address: string, now: number): boolean {
  const friend = useFriends.getState().friends.find(f => f.address === address);
  if (friend && friendState(friend, now) !== 'lapsed') return true;
  return Object.values(useEvents.getState().byCircle).some(c =>
    c.members.some(m => m.address === address),
  );
}

/** Sends one hello to a phone in range, if Visible nearby is on and it is due. */
export async function sayHello(
  address: string,
  now = Date.now(),
): Promise<void> {
  if (!useHello.getState().visible) return;
  const { mesh } = services();
  if (address === mesh.address()) return;
  if (!shouldSayHello(greeted.get(address), now)) return;
  if (useDirect.getState().blocked.includes(address)) return;
  if (knowsYou(address, now)) return;
  const profile = helloProfile();
  if (!profile || profile.name.trim() === '') return;
  // Before it is sent, so two calls at once say one hello; taken back if it didn't go.
  greeted.set(address, now);
  const tries = (unheard.get(address)?.tries ?? 0) + 1;
  arrived(address);
  const timer = setTimeout(() => {
    sayItAgain(address).catch(warn);
  }, HELLO_AGAIN_MS);
  // Under Jest a timer would hold the run open.
  (timer as { unref?: () => void }).unref?.();
  const mine: Unheard = { id: '', tries, timer };
  unheard.set(address, mine);
  try {
    mine.id = await mesh.sendDirect(
      address,
      encodeHello({
        name: profile.name,
        look: { symbol: profile.symbol, colour: profile.colour },
        at: now,
      }),
      {
        // A name is what a reader looking at who is near waits for (it went last of all until 1.2).
        priority: 'normal',
        // Older than this, the other phone ignores it, so one still waiting is dropped here.
        expiresAt: now + HELLO_MAX_AGE_MS,
      },
    );
  } catch (error) {
    if (greeted.get(address) === now) greeted.delete(address);
    throw error;
  }
}

/**
 * Answers a hello with your own (1.2), once every ten minutes at most: the one you sent may have
 * reached their phone while Visible nearby was still off there, which drops it.
 */
async function answerHello(address: string): Promise<void> {
  const now = Date.now();
  if (!shouldSayHello(answered.get(address), now)) return;
  answered.set(address, now);
  greeted.delete(address);
  await sayHello(address, now);
}

/**
 * Every direct message passes here first: a hello is kept (while Visible nearby is on) and never
 * stored as chat (resolves true); anything else resolves false and goes on as before.
 */
export async function takeHello(direct: IncomingDirect): Promise<boolean> {
  if (!isHello(direct.body)) return false;
  if (!useHello.getState().visible) return true;
  const database = await db();
  if (await isBlocked(database, direct.sender)) return true;
  const hello = decodeHello(direct.body, Date.now());
  if (!hello) return true;
  await recordHello(database, direct.sender, hello.name, hello.look, hello.at);
  await usePeople.getState().refresh();
  await answerHello(direct.sender).catch(warn);
  return true;
}

let attached = false;

/** Call once, before the mesh starts. */
export function attachHello(): void {
  if (attached) return;
  attached = true;
  const { mesh } = services();
  useHello.getState().load().catch(warn);
  mesh.on('chat_status', ({ messageId, status }) => {
    if (status !== 'delivered') return;
    for (const [address, { id }] of [...unheard])
      if (id === messageId) arrived(address);
  });
  mesh.on('neighbor_seen', ({ address }) => {
    sayHello(address).catch(warn);
  });
  useIdentity.subscribe((state, previous) => {
    if (state.phase === 'onboarding' && previous.phase !== 'onboarding')
      useHello.getState().forget();
    // Setup starts looking before there is a profile to show: greet whoever is here now.
    if (state.phase === 'ready' && previous.phase === 'onboarding')
      for (const address of useNearby.getState().present)
        sayHello(address).catch(warn);
  });
}

/** For tests: forget who was greeted and that listeners are attached. */
export function resetHelloForTests(): void {
  greeted.clear();
  answered.clear();
  forgetUnheard();
  attached = false;
  useHello.setState({ visible: false, chosen: false, profileId: null });
}
