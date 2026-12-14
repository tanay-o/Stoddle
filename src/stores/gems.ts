// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The dial's gems on this phone: which are earned, which the launch intro has shown, and your
 * order and hidden ones from Me → Dial. Kept in `kv`, on this phone only.
 */
import { useMemo } from 'react';
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import {
  GEMS,
  NO_PREFS,
  earnedGems,
  moveGem,
  newlyEarned,
  parseGemList,
  parsePrefs,
  dialGems,
} from '../domain/gems';
import type { DialPrefs, GemFacts, GemId } from '../domain/gems';
import { useEvents } from './events';
import { earnBloom } from './bloom';
import { useIdentity } from './identity';
import { services } from './services';

export const KV_GEMS_EARNED = 'gems_unlocked';
export const KV_GEMS_SEEN = 'gems_seen';
export const KV_DIAL_GEMS = 'dial_gems';

const ALWAYS = GEMS.filter(g => g.always).map(g => g.id);

interface GemsState {
  earned: GemId[];
  /** Earned gems the launch intro has shown. */
  seen: GemId[];
  prefs: DialPrefs;
  restored: boolean;
  restore(): Promise<void>;
  /** Latches any gem the facts now earn. */
  check(facts: GemFacts): Promise<void>;
  /** The intro has shown every earned gem. */
  markSeen(): void;
  setHidden(id: GemId, hidden: boolean): Promise<void>;
  move(id: GemId, delta: -1 | 1): Promise<void>;
  /** Every earned gem back on the dial in the default order, from Reset settings. Pays no Bloom. */
  resetPrefs(): Promise<void>;
  /** Back to a new phone's gems, without saving: Reset this phone has just wiped storage. */
  forget(): void;
}

const save = async (key: string, value: unknown) =>
  kvSet(await services().db, key, JSON.stringify(value));

const warn = (error: unknown) => console.warn('[gems]', error);

export const useGems = create<GemsState>()((set, get) => ({
  earned: ALWAYS,
  seen: ALWAYS,
  prefs: NO_PREFS,
  restored: false,

  async restore() {
    try {
      const db = await services().db;
      const [earned, seen, prefs] = await Promise.all([
        kvGet(db, KV_GEMS_EARNED),
        kvGet(db, KV_GEMS_SEEN),
        kvGet(db, KV_DIAL_GEMS),
      ]);
      set({
        earned: earnedGems(
          { inSharedCircle: false, meetupFromSomeoneElse: false },
          parseGemList(earned),
        ),
        seen: seen === null ? ALWAYS : parseGemList(seen),
        prefs: parsePrefs(prefs),
      });
    } finally {
      set({ restored: true });
    }
  },

  async check(facts) {
    const before = get().earned;
    const after = earnedGems(facts, before);
    const fresh = newlyEarned(before, after);
    if (fresh.length === 0) return;
    set({ earned: after });
    await save(KV_GEMS_EARNED, after);
    for (const gemId of fresh) await earnBloom({ kind: 'gem', gemId });
  },

  markSeen() {
    const { earned, seen } = get();
    if (newlyEarned(seen, earned).length === 0) return;
    set({ seen: earned });
    save(KV_GEMS_SEEN, earned).catch(warn);
  },

  async setHidden(id, hidden) {
    if (id === 'me') return;
    const { prefs } = get();
    const others = prefs.hidden.filter(h => h !== id);
    const next = { ...prefs, hidden: hidden ? [...others, id] : others };
    set({ prefs: next });
    await save(KV_DIAL_GEMS, next);
    await earnBloom({ kind: 'dial' });
  },

  async move(id, delta) {
    const { prefs, earned } = get();
    // Moves within the full order, hidden gems included, so they keep their place.
    const full = dialGems(earned, { ...prefs, hidden: [] });
    const next = { ...prefs, order: moveGem(full, id, delta) };
    set({ prefs: next });
    await save(KV_DIAL_GEMS, next);
    await earnBloom({ kind: 'dial' });
  },

  async resetPrefs() {
    set({ prefs: NO_PREFS });
    await save(KV_DIAL_GEMS, NO_PREFS);
  },

  forget() {
    set({ earned: ALWAYS, seen: ALWAYS, prefs: NO_PREFS });
  },
}));

/** The gems on the dial now, in order. */
export const useDialGems = (): GemId[] => {
  const earned = useGems(state => state.earned);
  const prefs = useGems(state => state.prefs);
  return useMemo(() => dialGems(earned, prefs), [earned, prefs]);
};

/** What the phone knows that earns gems, from every circle's members and meetups. */
export function gemFacts(
  byCircle: ReturnType<typeof useEvents.getState>['byCircle'],
  me: string | null,
): GemFacts {
  const circles = Object.values(byCircle);
  return {
    inSharedCircle: circles.some(c => c.members.length >= 2),
    meetupFromSomeoneElse: circles.some(c =>
      c.events.some(e => !!me && e.hostAddress !== me),
    ),
  };
}

/** Restores the gems and earns new ones as circles and meetups change. */
export function attachGems(): void {
  useGems.getState().restore().catch(warn);
  useEvents.subscribe((state, previous) => {
    if (state.byCircle === previous.byCircle) return;
    useGems
      .getState()
      .check(gemFacts(state.byCircle, services().mesh.address()))
      .catch(warn);
  });
  useIdentity.subscribe((state, previous) => {
    if (state.phase === 'onboarding' && previous.phase !== 'onboarding')
      useGems.getState().forget();
  });
}
