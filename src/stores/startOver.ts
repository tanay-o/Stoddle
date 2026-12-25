// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Start over (1.2): save a copy of all your reading, erase the phone, then bring the copy back in
 * setup. Nothing can be erased before the file is saved. The copy's words stay in memory, so there
 * is no file to look for; if the app closes in between, the saved file does the same.
 */
import { create } from 'zustand';

import { listCircleIds } from '../data/circles';
import { saveWholeCopy } from './exportData';
import { useIdentity } from './identity';
import { useLibrary } from './library';
import { services } from './services';

interface StartOverState {
  /** The saved copy's words; null until the file is saved. */
  copy: string | null;
  /** Opens the Save dialog. False when it was closed without saving. */
  save(): Promise<boolean>;
  /** Erases the phone as Reset this phone does. Refuses while no copy is saved. */
  erase(): Promise<boolean>;
  /** Brought back, or left: the words go. */
  forget(): void;
}

export const useStartOver = create<StartOverState>()((set, get) => ({
  copy: null,
  async save() {
    const copy = await saveWholeCopy();
    if (copy !== null) set({ copy });
    return copy !== null;
  },
  async erase() {
    if (get().copy === null) return false;
    await useIdentity.getState().reset();
    await useLibrary.getState().refresh();
    return true;
  },
  forget: () => set({ copy: null }),
}));

/** The circles that would be left with no admin: this phone is the only one, and others are in it. */
export async function circlesLeftAlone(): Promise<string[]> {
  const { mesh, db } = services();
  const me = mesh.address();
  if (!me) return [];
  const alone: string[] = [];
  for (const id of await listCircleIds(await db)) {
    const roles = await mesh
      .roles(id)
      .catch(() => ({} as Record<string, string>));
    const others = Object.keys(roles).filter(address => address !== me);
    if (
      roles[me] === 'admin' &&
      others.length > 0 &&
      others.every(address => roles[address] !== 'admin')
    )
      alone.push(id);
  }
  return alone;
}
