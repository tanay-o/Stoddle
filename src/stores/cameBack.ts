// SPDX-License-Identifier: AGPL-3.0-or-later
/** What came back (1.2): the loan whose page is open, over whatever screen the book came back on. */
import { create } from 'zustand';

interface CameBackState {
  loanId: string | null;
  show(loanId: string): void;
  close(): void;
}

export const useCameBack = create<CameBackState>()(set => ({
  loanId: null,
  show: loanId => set({ loanId }),
  close: () => set({ loanId: null }),
}));
