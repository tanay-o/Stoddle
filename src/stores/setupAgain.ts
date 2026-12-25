// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Setup for a reader who already has Stoddle (1.2): the invitation, shown once, and setup taken
 * again to look over the profile in use or to make another beside it. Until the end nothing about
 * a profile changes, so leaving midway keeps it as it was.
 */
import { create } from 'zustand';

import { kvGet, kvSet } from '../data/kv';
import { services } from './services';

export const KV_SETUP_SEEN = 'setup.seen';
/** Raise it to invite readers to a later setup. */
export const SETUP_VERSION = 1;

interface SetupAgainState {
  /** Read from the phone; nothing is offered before that. */
  loaded: boolean;
  /** The setup this phone has taken, or said no to; 0 for none. */
  seen: number;
  /** Setup is being taken again, and how. */
  taking: 'keep' | 'new' | null;
  /** The invitation is open. */
  inviting: boolean;
  /** It opened in this launch, so nothing else opens by itself. */
  invited: boolean;
  load(): Promise<void>;
  /** Taken, or Not now: the invitation doesn't come again. */
  handled(): Promise<void>;
  /** Opens the invitation: by itself once, or from Settings → Help. */
  invite(): void;
  /** Closes it. */
  dismiss(): void;
  begin(way: 'keep' | 'new'): void;
  /** Out of setup, whether finished or left. */
  leave(): void;
  /** Reset this phone. */
  forget(): void;
}

export const useSetupAgain = create<SetupAgainState>()((set, get) => ({
  loaded: false,
  seen: 0,
  taking: null,
  inviting: false,
  invited: false,
  async load() {
    const seen = Number(await kvGet(await services().db, KV_SETUP_SEEN));
    set({ seen: seen > 0 ? seen : 0, loaded: true });
  },
  async handled() {
    if (get().seen === SETUP_VERSION) return;
    set({ seen: SETUP_VERSION });
    await kvSet(await services().db, KV_SETUP_SEEN, String(SETUP_VERSION));
  },
  invite: () => set({ inviting: true, invited: true }),
  dismiss: () => set({ inviting: false }),
  begin: way => set({ taking: way, inviting: false }),
  leave: () => set({ taking: null }),
  forget: () => set({ seen: 0, taking: null, inviting: false, invited: false }),
}));

/** Whether to invite: the phone was set up before, by an older setup. */
export function invitationDue(
  state: Pick<SetupAgainState, 'loaded' | 'seen' | 'taking'>,
): boolean {
  return state.loaded && state.taking === null && state.seen < SETUP_VERSION;
}
