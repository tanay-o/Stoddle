// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Two things said once about sync (1.2, user-approved pictures 2026-12-28): the question before the
 * first Start sync, whether people nearby may find this phone, and the note to a reader who had
 * Stoddle before that sync now waits for them. `features/SyncAskHost.tsx` draws both.
 */
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import { useHello } from './hello';
import { services } from './services';

export const KV_SYNC_NOTE = 'sync.note';

interface SyncAskState {
  /** The question is open. */
  asking: boolean;
  /** Places that can draw it, oldest first: the newest does, over a sheet that is open. */
  hosts: number[];
  /** Whether the note was shown, or isn't for this reader; null until read. */
  noted: boolean | null;
  load(): Promise<void>;
  /** The note has been seen, or this phone was set up with sync as it is now. */
  noteHandled(): Promise<void>;
  /** Asks unless they have chosen already. Resolves once there is an answer. */
  askVisible(): Promise<void>;
  answer(visible: boolean): Promise<void>;
  addHost(): number;
  dropHost(id: number): void;
  /** Reset this phone. */
  forget(): void;
}

let waiting: (() => void)[] = [];
let nextHost = 1;

export const useSyncAsk = create<SyncAskState>()((set, get) => ({
  asking: false,
  hosts: [],
  noted: null,

  async load() {
    set({ noted: (await kvGet(await services().db, KV_SYNC_NOTE)) === '1' });
  },

  async noteHandled() {
    if (get().noted) return;
    set({ noted: true });
    await kvSet(await services().db, KV_SYNC_NOTE, '1');
  },

  askVisible() {
    const { visible, chosen } = useHello.getState();
    // Nowhere to draw it, as in a test of one screen: sync still starts, hidden as before.
    if (visible || chosen || get().hosts.length === 0) return Promise.resolve();
    return new Promise<void>(resolve => {
      waiting.push(resolve);
      set({ asking: true });
    });
  },

  async answer(visible) {
    if (!get().asking) return;
    set({ asking: false });
    try {
      await useHello.getState().setVisible(visible);
    } finally {
      const done = waiting;
      waiting = [];
      done.forEach(go => go());
    }
  },

  addHost() {
    const id = nextHost++;
    set(state => ({ hosts: [...state.hosts, id] }));
    return id;
  },
  dropHost(id) {
    set(state => ({ hosts: state.hosts.filter(h => h !== id) }));
  },

  forget: () => set({ noted: null }),
}));
