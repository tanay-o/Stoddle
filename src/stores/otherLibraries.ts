// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Whether the libraries after Open Library may be asked (2026-12-30): only once the reader was told
 * of them, by the note after an update, by setup, or by a question they said yes to, and never
 * while Internet lookups are off.
 */
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import { coversAllowed } from '../domain/look';
import { useAppearance } from './appearance';
import { services } from './services';

export const KV_LIBRARIES_TOLD = 'lookups.others_told';

interface OtherLibrariesState {
  /** Null until read. */
  told: boolean | null;
  load(): Promise<void>;
  tell(): Promise<void>;
  /** Reset this phone. */
  forget(): void;
}

export const useOtherLibraries = create<OtherLibrariesState>()((set, get) => ({
  told: null,

  async load() {
    set({
      told: (await kvGet(await services().db, KV_LIBRARIES_TOLD)) === '1',
    });
  },

  async tell() {
    if (get().told) return;
    set({ told: true });
    await kvSet(await services().db, KV_LIBRARIES_TOLD, '1');
  },

  forget: () => set({ told: null }),
}));

export const othersAllowed = (): boolean =>
  useOtherLibraries.getState().told === true &&
  coversAllowed(useAppearance.getState().internet);
