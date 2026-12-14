// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * What the launch layer waits for beyond the app opening: Log's first covers having drawn, so the
 * reveal never shows a cover popping in late. See `launchReady` in src/domain/launchGate.ts.
 */
import { create } from 'zustand';

interface LaunchState {
  coversReady: boolean;
  markCoversReady: () => void;
}

export const useLaunch = create<LaunchState>()(set => ({
  coversReady: false,
  markCoversReady: () => set({ coversReady: true }),
}));
