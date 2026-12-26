// SPDX-License-Identifier: AGPL-3.0-or-later
/** The reader's own emoji (1.1) and letters (1.2) in the pickers, kept on this phone. A profile keeps its own anyway. */
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import { toSymbol, withOwnEmoji } from '../domain/profile';
import type { ProfileSymbol } from '../domain/profile';
import { services } from './services';

export const KV_OWN_EMOJI = 'profile_own_emoji';

interface OwnEmojiState {
  own: ProfileSymbol[];
  load(): Promise<void>;
  add(symbol: ProfileSymbol): Promise<void>;
  forget(): void;
}

export const useOwnEmoji = create<OwnEmojiState>()((set, get) => ({
  own: [],

  async load() {
    let own: ProfileSymbol[] = [];
    try {
      const saved: unknown = JSON.parse(
        (await kvGet(await services().db, KV_OWN_EMOJI)) ?? '[]',
      );
      if (Array.isArray(saved))
        own = saved.reduce<ProfileSymbol[]>((all, each) => {
          const symbol = toSymbol(each);
          return symbol ? withOwnEmoji(all, symbol) : all;
        }, []);
    } catch {
      own = [];
    }
    set({ own });
  },

  async add(symbol) {
    const own = withOwnEmoji(get().own, symbol);
    if (own === get().own) return;
    set({ own });
    await kvSet(await services().db, KV_OWN_EMOJI, JSON.stringify(own));
  },

  forget: () => set({ own: [] }),
}));
