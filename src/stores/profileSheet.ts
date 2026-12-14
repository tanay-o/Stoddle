// SPDX-License-Identifier: AGPL-3.0-or-later
/** The one profile sheet: whose it is, and the circle it was opened from (null outside one). */
import { create } from 'zustand';

interface ProfileSheetState {
  address: string | null;
  circleId: string | null;
  open(address: string, circleId: string | null): void;
  close(): void;
}

export const useProfileSheet = create<ProfileSheetState>()(set => ({
  address: null,
  circleId: null,
  open: (address, circleId) => set({ address, circleId }),
  close: () => set({ address: null, circleId: null }),
}));
