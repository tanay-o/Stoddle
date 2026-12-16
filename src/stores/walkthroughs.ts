// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The walkthroughs this phone has seen, the milestones it has reached, the Show tips switch, and
 * the one walkthrough showing now. Kept per phone in `kv`, not per reader profile; Reset this
 * phone clears it and Reset settings turns tips back on. See src/domain/walkthroughs.ts.
 */
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import {
  GEM_HOLD_DAYS,
  NEW_MEMORY,
  countDay,
  dueWalkthrough,
  parseMemory,
  walkthroughById,
} from '../domain/walkthroughs';
import type {
  MilestoneKey,
  WalkthroughId,
  WalkthroughMemory,
  WalkthroughScreen,
} from '../domain/walkthroughs';
import { services } from './services';

export const KV_WALKTHROUGHS = 'walkthroughs';

interface WalkthroughsState extends WalkthroughMemory {
  /** True once the saved memory has been read; nothing starts before then. */
  loaded: boolean;
  active: WalkthroughId | null;
  step: number;
  /** Started from Settings → Help: its last card offers no No more tips. */
  replaying: boolean;
  /**
   * The screen whose visit started the one showing, or null for a replay. If that screen goes, or
   * becomes blocked (a Log reading page put away, say), the walkthrough is dropped unseen and starts
   * again on the next visit: a tip on a screen nobody sees would hold every tap.
   */
  activeOn: WalkthroughScreen | null;
  /** The screen focused now, and whether a walkthrough started during this visit. */
  focus: WalkthroughScreen | null;
  startedThisVisit: boolean;
  load(now: number, timeZone: string): Promise<void>;
  /** A screen is focused (or became unblocked): start the walkthrough due there, if any. */
  visit(screen: WalkthroughScreen, blocked: boolean): void;
  /** The screen lost focus; its next focus is a new visit, and a walkthrough it started is dropped. */
  leave(screen: WalkthroughScreen): void;
  reach(key: MilestoneKey): Promise<void>;
  next(): Promise<void>;
  skip(): Promise<void>;
  stopAll(): Promise<void>;
  replay(id: WalkthroughId): void;
  setShowTips(on: boolean): Promise<void>;
  /** Back to a new phone's memory, without saving: Reset this phone has just wiped storage. */
  forget(): void;
}

function memoryOf(state: WalkthroughMemory): WalkthroughMemory {
  return {
    seen: state.seen,
    reached: state.reached,
    showTips: state.showTips,
    days: state.days,
  };
}

async function save(memory: WalkthroughMemory): Promise<void> {
  await kvSet(await services().db, KV_WALKTHROUGHS, JSON.stringify(memoryOf(memory)));
}

const IDLE = {
  active: null,
  step: 0,
  replaying: false,
  activeOn: null,
} as const;

export const useWalkthroughs = create<WalkthroughsState>()((set, get) => {
  async function finish(patch: Partial<WalkthroughMemory> = {}): Promise<void> {
    const { active, seen } = get();
    if (active === null) return;
    set({
      ...IDLE,
      ...patch,
      seen: seen.includes(active) ? seen : [...seen, active],
    });
    await save(get());
  }

  return {
    ...NEW_MEMORY,
    ...IDLE,
    loaded: false,
    focus: null,
    startedThisVisit: false,

    async load(now, timeZone) {
      const raw = await kvGet(await services().db, KV_WALKTHROUGHS);
      const memory = parseMemory(raw);
      const days = countDay(memory.days, now, timeZone);
      const reached =
        days.length >= GEM_HOLD_DAYS && !memory.reached.includes('gemHold')
          ? [...memory.reached, 'gemHold' as const]
          : memory.reached;
      set({ ...memory, days, reached, loaded: true });
      if (days !== memory.days || reached !== memory.reached) await save(get());
    },

    visit(screen, blocked) {
      const state = get();
      const fresh = state.focus !== screen;
      if (fresh) set({ focus: screen, startedThisVisit: false });
      if (blocked && state.active !== null && state.activeOn === screen) {
        // Its screen can't show it now: it starts again once the screen is unblocked.
        set({ ...IDLE, startedThisVisit: false });
        return;
      }
      if (!state.loaded || state.active !== null) return;
      if (!fresh && state.startedThisVisit) return;
      const due = dueWalkthrough(state, screen, blocked);
      if (due === null) return;
      set({
        active: due,
        step: 0,
        replaying: false,
        activeOn: screen,
        startedThisVisit: true,
      });
    },

    leave(screen) {
      const { focus, active, activeOn } = get();
      if (active !== null && activeOn === screen) set({ ...IDLE });
      if (focus === screen) set({ focus: null, startedThisVisit: false });
    },

    async reach(key) {
      const { reached, seen } = get();
      if (reached.includes(key)) return;
      // The welcome Bloom paid at the first launch comes before the basics; it isn't the moment.
      if (key === 'firstBloom' && !seen.includes('basics')) return;
      set({ reached: [...reached, key] });
      await save(get());
    },

    async next() {
      const { active, step } = get();
      if (active === null) return;
      if (step + 1 < walkthroughById(active).steps.length) {
        set({ step: step + 1 });
        return;
      }
      await finish();
    },

    async skip() {
      await finish();
    },

    async stopAll() {
      await finish({ showTips: false });
    },

    replay(id) {
      set({ active: id, step: 0, replaying: true, activeOn: null });
    },

    async setShowTips(on) {
      set({ showTips: on });
      await save(get());
    },

    forget() {
      set({
        ...NEW_MEMORY,
        ...IDLE,
        focus: null,
        startedThisVisit: false,
      });
    },
  };
});
