// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The goals questions (F22, 1.2): whether they are open, over whatever screen asked, and the goal
 * year they were last shown, set or changed for, so they open by themselves only once a year
 * (`goalsDue`). The goals themselves are in the library store.
 */
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import { goalYear } from '../domain/goals';
import type { Goals } from '../domain/goals';
import { deviceTimeZone } from './device';
import { useLibrary } from './library';
import { services } from './services';

export const KV_GOALS_HANDLED = 'reading.goals_handled';
export const KV_GOALS_FINISHED = 'reading.goals_finished';

interface GoalsPageState {
  visible: boolean;
  /** Read from the phone; nothing opens by itself before that. */
  loaded: boolean;
  handledFor: number | null;
  /** The goal year the questions were last gone through for, whatever was skipped. */
  finishedFor: number | null;
  load(): Promise<void>;
  show(): void;
  close(): void;
  /** Shown, answered or skipped: not again by themselves this year. */
  handled(): Promise<void>;
  /** Saves the goals, which also counts as handled. */
  save(goals: Goals): Promise<void>;
  /** Reset this phone. */
  forget(): void;
}

export const useGoalsPage = create<GoalsPageState>()((set, get) => ({
  visible: false,
  loaded: false,
  handledFor: null,
  finishedFor: null,
  async load() {
    const db = await services().db;
    const read = async (key: string) => {
      const year = Number(await kvGet(db, key));
      return year > 0 ? year : null;
    };
    const [handledFor, finishedFor] = await Promise.all([
      read(KV_GOALS_HANDLED),
      read(KV_GOALS_FINISHED),
    ]);
    set({ handledFor, finishedFor, loaded: true });
  },
  show: () => set({ visible: true }),
  close: () => set({ visible: false }),
  async handled() {
    const year = goalYear(Date.now(), deviceTimeZone());
    set({ handledFor: year });
    await kvSet(await services().db, KV_GOALS_HANDLED, String(year));
  },
  async save(goals) {
    await useLibrary.getState().setGoals(goals);
    await get().handled();
    const year = goalYear(Date.now(), deviceTimeZone());
    set({ finishedFor: year });
    await kvSet(await services().db, KV_GOALS_FINISHED, String(year));
  },
  forget: () => set({ visible: false, handledFor: null, finishedFor: null }),
}));
